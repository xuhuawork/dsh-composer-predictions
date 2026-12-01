import { Remote, RemoteError, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import { BlockAssembler, createUserMessage } from "@deepseek-ai/dsh-llm";
import {
  DEFAULT_MAX_INPUT_CHARS,
  DEFAULT_MAX_MESSAGES,
  DEFAULT_MAX_OUTPUT_TOKENS,
  DEFAULT_TIMEOUT_MS,
  buildPredictionPrompt,
  extractRecentConversation,
  parsePredictionResponse,
} from "./core.js";

const MAX_CACHE_ENTRIES = 64;

/** Select the lowest supported reasoning effort for snappy sidecar prediction latency. */
function selectFastestReasoningEffort(model) {
  return model?.reasoning?.efforts?.[0]?.id;
}

/** Combine an optional caller AbortSignal with a hard timeout AbortController. */
function createDeadlineSignal(parentSignal, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`composer-predictions: timed out after ${timeoutMs}ms`));
  }, timeoutMs);
  if (typeof timer.unref === "function") timer.unref();

  const onParentAbort = () => {
    controller.abort(parentSignal.reason ?? new Error("composer-predictions: aborted by caller"));
  };

  if (parentSignal) {
    if (parentSignal.aborted) {
      onParentAbort();
    } else {
      parentSignal.addEventListener("abort", onParentAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    dispose() {
      clearTimeout(timer);
      if (parentSignal) {
        parentSignal.removeEventListener("abort", onParentAbort);
      }
    },
  };
}

/**
 * Host Cordis service for DeepSeek Harness Composer Predictions.
 *
 * Strictly read-only on Sessions: never calls `session.append(...)`,
 * never mutates system prompts or tools, and leaves main Prompt Cache untouched.
 */
export class ComposerPredictionsService extends TypertRemoteService {
  static inject = {
    llm: { required: true },
    sessions: { required: true },
    agentDefaultModel: { required: false },
  };

  static name = "composerPredictions";

  #cache = new Map();
  #inFlight = new Map();
  #config;

  constructor(ctx, config = {}) {
    super(ctx, "composerPredictions");
    this.#config = {
      maxMessages: Number.isInteger(config?.maxMessages) && config.maxMessages > 0 ? config.maxMessages : DEFAULT_MAX_MESSAGES,
      maxInputChars: Number.isInteger(config?.maxInputChars) && config.maxInputChars > 0 ? config.maxInputChars : DEFAULT_MAX_INPUT_CHARS,
      maxOutputTokens: Number.isInteger(config?.maxOutputTokens) && config.maxOutputTokens > 0 ? config.maxOutputTokens : DEFAULT_MAX_OUTPUT_TOKENS,
      timeoutMs: Number.isInteger(config?.timeoutMs) && config.timeoutMs > 0 ? config.timeoutMs : DEFAULT_TIMEOUT_MS,
      provider: typeof config?.provider === "string" && config.provider.trim() ? config.provider.trim() : undefined,
      model: typeof config?.model === "string" && config.model.trim() ? config.model.trim() : undefined,
    };

    ctx.on("session/disposed", (session) => {
      const sid = session?.id;
      if (!sid) return;
      this.#evictSession(sid);
    });

    ctx.effect(() => () => {
      for (const ctrl of this.#inFlight.values()) {
        ctrl.abort(new Error("composer-predictions: service disposed"));
      }
      this.#inFlight.clear();
      this.#cache.clear();
    });
  }

  #evictSession(sessionId) {
    const prefix = `${sessionId}:`;
    for (const key of Array.from(this.#cache.keys())) {
      if (key.startsWith(prefix)) this.#cache.delete(key);
    }
    const active = this.#inFlight.get(sessionId);
    if (active) {
      active.abort(new Error("composer-predictions: session disposed"));
      this.#inFlight.delete(sessionId);
    }
  }

  #setCache(key, value) {
    if (this.#cache.has(key)) this.#cache.delete(key);
    this.#cache.set(key, value);
    while (this.#cache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = this.#cache.keys().next().value;
      this.#cache.delete(oldestKey);
    }
  }

  #resolveRoute(extractedRoute) {
    if (this.#config.provider && this.#config.model) {
      return { provider: this.#config.provider, model: this.#config.model };
    }
    if (extractedRoute?.provider && extractedRoute?.model) {
      return extractedRoute;
    }
    const def = this.ctx.agentDefaultModel?.currentSelection?.();
    if (def?.provider && def?.model) {
      return { provider: def.provider, model: def.model };
    }
    return null;
  }

  async generate(request, signal) {
    const sessionId = request?.sessionId;
    if (typeof sessionId !== "string" || !sessionId.trim()) {
      throw new RemoteError("composerPredictions/invalid", "sessionId is required", {});
    }

    const session = this.ctx.sessions.get(sessionId);
    if (!session) {
      return {
        eligible: false,
        turnSignature: "",
        language: request.fallbackLanguage === "zh" ? "zh" : "en",
        cached: false,
        suggestions: [],
      };
    }

    const extracted = extractRecentConversation(session, {
      maxMessages: this.#config.maxMessages,
      maxInputChars: this.#config.maxInputChars,
      fallbackLanguage: request.fallbackLanguage,
    });

    if (!extracted.eligible || extracted.messages.length === 0) {
      return {
        eligible: false,
        turnSignature: extracted.turnSignature,
        language: extracted.language,
        cached: false,
        suggestions: [],
      };
    }

    const cacheKey = `${sessionId}:${extracted.turnSignature}`;
    if (!request.forceRefresh && this.#cache.has(cacheKey)) {
      const cached = this.#cache.get(cacheKey);
      return {
        eligible: true,
        turnSignature: extracted.turnSignature,
        language: extracted.language,
        cached: true,
        suggestions: cached,
      };
    }

    const route = this.#resolveRoute(extracted.route);
    if (!route) {
      throw new RemoteError("composerPredictions/no-model", "No active or default LLM route is configured", {});
    }

    // Cancel any superseded in-flight generation for the same session
    const prevCtrl = this.#inFlight.get(sessionId);
    if (prevCtrl) {
      prevCtrl.abort(new Error("composer-predictions: superseded by newer request"));
    }
    const localCtrl = new AbortController();
    this.#inFlight.set(sessionId, localCtrl);

    const onCallerAbort = () => localCtrl.abort(signal.reason);
    if (signal) {
      if (signal.aborted) {
        onCallerAbort();
      } else {
        signal.addEventListener("abort", onCallerAbort, { once: true });
      }
    }

    const deadline = createDeadlineSignal(localCtrl.signal, this.#config.timeoutMs);

    try {
      deadline.signal.throwIfAborted();
      const { system, userInput } = buildPredictionPrompt(
        extracted.messages,
        extracted.language,
        request.forceRefresh ? request.excludeLabels : []
      );

      const call = await this.ctx.llm.prepareCall(
        {
          provider: route.provider,
          model: route.model,
          maxTokens: this.#config.maxOutputTokens,
        },
        deadline.signal,
        (controls, model) => {
          const effort = selectFastestReasoningEffort(model);
          return {
            ...controls,
            ...(effort === undefined ? {} : { reasoningEffort: effort }),
          };
        }
      );

      const userMsg = createUserMessage({
        content: [{ type: "text", text: userInput }],
        source: { kind: "dsh-composer-predictions" },
      });

      const options = Object.freeze({
        ...call.config,
        messages: [userMsg],
        system,
        sessionId,
        purpose: "composer-predictions",
        signal: deadline.signal,
      });

      const assembler = new BlockAssembler();
      for await (const chunk of call.stream(options)) {
        deadline.signal.throwIfAborted();
        assembler.push(chunk);
      }

      deadline.signal.throwIfAborted();
      const text = assembler
        .blocks()
        .filter((b) => b && b.type === "text" && typeof b.text === "string")
        .map((b) => b.text)
        .join("\n");

      const suggestions = parsePredictionResponse(text);
      if (suggestions.length > 0) {
        this.#setCache(cacheKey, suggestions);
      }

      return {
        eligible: true,
        turnSignature: extracted.turnSignature,
        language: extracted.language,
        cached: false,
        suggestions,
      };
    } catch (err) {
      if (signal?.aborted || localCtrl.signal.aborted) {
        throw err;
      }
      throw new RemoteError("composerPredictions/failed", err?.message || "Prediction generation failed", {});
    } finally {
      deadline.dispose();
      if (signal) signal.removeEventListener("abort", onCallerAbort);
      if (this.#inFlight.get(sessionId) === localCtrl) {
        this.#inFlight.delete(sessionId);
      }
    }
  }
}

// Register official Typert @Remote marker cleanly in pure ESM (no transpiler required)
Remote(ComposerPredictionsService.prototype.generate, {
  kind: "method",
  name: "generate",
  private: false,
  static: false,
  addInitializer(fn) {
    fn.call(Object.create(ComposerPredictionsService.prototype));
  },
});

export default ComposerPredictionsService;
