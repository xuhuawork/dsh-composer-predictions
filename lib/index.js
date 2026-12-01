import { createRequire } from "node:module";
import { Remote, RemoteError, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import { BlockAssembler, createUserMessage } from "@deepseek-ai/dsh-llm";

let z = null;
try {
  const hostRequire = createRequire(import.meta.resolve("@deepseek-ai/dsh-typert-protocol/remote-info"));
  const mod = hostRequire("@deepseek-ai/schemastery");
  z = mod?.default ?? mod;
} catch {
  // Optional schema metadata; runtime validation remains enforced in constructor
}
import {
  DEFAULT_MAX_INPUT_CHARS,
  DEFAULT_MAX_MESSAGES,
  DEFAULT_MAX_OUTPUT_TOKENS,
  DEFAULT_TIMEOUT_MS,
  buildCandidateRoutes,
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
 * NOTE: Uses plain instance properties (not JS `#private` fields) because Cordis
 * dispatches Service methods through a Proxy receiver.
 *
 * Strictly read-only on Sessions: never calls `session.append(...)`,
 * never mutates system prompts or tools, and leaves main Prompt Cache untouched.
 */
export class ComposerPredictionsService extends TypertRemoteService {
  static inject = {
    llm: { required: true },
    sessions: { required: true },
    sessionQuery: { required: false },
    agentDefaultModel: { required: false },
  };

  static name = "composerPredictions";

  static Config = z
    ? z.object({
        provider: z.string().description("Optional fast-model provider override for sidecar predictions (e.g. deepseek-account)."),
        model: z.string().description("Optional fast-model ID override for sidecar predictions (e.g. deepseek-flash)."),
        maxMessages: z.number().step(1).min(1).max(20).default(DEFAULT_MAX_MESSAGES).description("Maximum recent visible user/assistant messages sent."),
        maxInputChars: z.number().step(1).min(500).max(40000).default(DEFAULT_MAX_INPUT_CHARS).description("Maximum total characters extracted from recent messages."),
        maxOutputTokens: z.number().step(1).min(64).max(2048).default(DEFAULT_MAX_OUTPUT_TOKENS).description("Maximum output tokens for sidecar predictions."),
        timeoutMs: z.number().step(1).min(3000).max(150000).default(DEFAULT_TIMEOUT_MS).description("Hard timeout in milliseconds per prediction request."),
      })
    : undefined;

  constructor(ctx, config = {}) {
    super(ctx, "composerPredictions");
    this._cache = new Map();
    this._inFlight = new Map();
    this._config = {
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
      this._evictSession(sid);
    });

    ctx.effect(() => () => {
      for (const ctrl of this._inFlight.values()) {
        ctrl.abort(new Error("composer-predictions: service disposed"));
      }
      this._inFlight.clear();
      this._cache.clear();
    });
  }

  _evictSession(sessionId) {
    const prefix = `${sessionId}:`;
    for (const key of Array.from(this._cache.keys())) {
      if (key.startsWith(prefix)) this._cache.delete(key);
    }
    const active = this._inFlight.get(sessionId);
    if (active) {
      active.abort(new Error("composer-predictions: session disposed"));
      this._inFlight.delete(sessionId);
    }
  }

  _setCache(key, value) {
    if (this._cache.has(key)) this._cache.delete(key);
    this._cache.set(key, value);
    while (this._cache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = this._cache.keys().next().value;
      this._cache.delete(oldestKey);
    }
  }

  _resolveCandidateRoutes(extractedRoute) {
    return buildCandidateRoutes({
      configProvider: this._config.provider,
      configModel: this._config.model,
      sessionRoute: extractedRoute,
      defaultRoute: this.ctx.agentDefaultModel?.currentSelection?.(),
    });
  }

  async _prepareCallWithFallback(candidates, signal) {
    let lastErr = null;
    for (const route of candidates) {
      try {
        return await this.ctx.llm.prepareCall(
          {
            provider: route.provider,
            model: route.model,
            maxTokens: this._config.maxOutputTokens,
          },
          signal,
          (controls, model) => {
            const effort = selectFastestReasoningEffort(model);
            return {
              ...controls,
              ...(effort === undefined ? {} : { reasoningEffort: effort }),
            };
          }
        );
      } catch (err) {
        if (signal?.aborted) throw err;
        lastErr = err;
      }
    }
    throw lastErr || new RemoteError("composerPredictions/no-model", "No active or default LLM route is available", {});
  }

  async generate(request, signal) {
    const sessionId = request?.sessionId;
    if (typeof sessionId !== "string" || !sessionId.trim()) {
      throw new RemoteError("composerPredictions/invalid", "sessionId is required", {});
    }

    let sessionSource = this.ctx.sessions.get(sessionId);
    let observation = null;
    try {
      if (!sessionSource && this.ctx.sessionQuery?.observeSession) {
        try {
          observation = await this.ctx.sessionQuery.observeSession(sessionId, {
            signal,
            projectionMode: "none",
          });
          if (Array.isArray(observation?.events)) {
            sessionSource = observation.events;
          }
        } catch (err) {
          // Cold session not yet persisted (e.g. brand-new empty session) -> ineligible
          if (err?.code === "SESSION_QUERY_SESSION_NOT_FOUND") {
            sessionSource = null;
          } else {
            throw err;
          }
        }
      }

      if (!sessionSource) {
        return {
          eligible: false,
          turnSignature: "",
          language: request.fallbackLanguage === "zh" ? "zh" : "en",
          cached: false,
          suggestions: [],
        };
      }

      var extracted = extractRecentConversation(sessionSource, {
        maxMessages: this._config.maxMessages,
        maxInputChars: this._config.maxInputChars,
        fallbackLanguage: request.fallbackLanguage,
      });
    } finally {
      if (observation) {
        try {
          if (typeof observation[Symbol.dispose] === "function") observation[Symbol.dispose]();
          else if (typeof observation.dispose === "function") observation.dispose();
        } catch {
          // Ignore observation disposal errors
        }
      }
    }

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
    if (!request.forceRefresh && this._cache.has(cacheKey)) {
      const cached = this._cache.get(cacheKey);
      return {
        eligible: true,
        turnSignature: extracted.turnSignature,
        language: extracted.language,
        cached: true,
        suggestions: cached,
      };
    }

    const candidateRoutes = this._resolveCandidateRoutes(extracted.route);
    if (candidateRoutes.length === 0) {
      throw new RemoteError("composerPredictions/no-model", "No active or default LLM route is configured", {});
    }

    // Cancel any superseded in-flight generation for the same session
    const prevCtrl = this._inFlight.get(sessionId);
    if (prevCtrl) {
      prevCtrl.abort(new Error("composer-predictions: superseded by newer request"));
    }
    const localCtrl = new AbortController();
    this._inFlight.set(sessionId, localCtrl);

    const onCallerAbort = () => localCtrl.abort(signal.reason);
    if (signal) {
      if (signal.aborted) {
        onCallerAbort();
      } else {
        signal.addEventListener("abort", onCallerAbort, { once: true });
      }
    }

    const deadline = createDeadlineSignal(localCtrl.signal, this._config.timeoutMs);

    try {
      deadline.signal.throwIfAborted();
      const { system, userInput } = buildPredictionPrompt(
        extracted.messages,
        extracted.language,
        request.forceRefresh ? request.excludeLabels : []
      );

      const call = await this._prepareCallWithFallback(candidateRoutes, deadline.signal);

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
        this._setCache(cacheKey, suggestions);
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
      if (this._inFlight.get(sessionId) === localCtrl) {
        this._inFlight.delete(sessionId);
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
