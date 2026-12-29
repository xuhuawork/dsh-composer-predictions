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
// Private identities: a dependency can forge a RemoteError, not these signals.
const INVALID = Symbol(), NO_MODEL = Symbol(), CANCELLED = Symbol(), TIMEOUT = Symbol(), FAILED = Symbol();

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
    this._reads = new Map();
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
      for (const read of this._reads.values()) read.ctrl.abort();
      this._reads.clear();
      for (const { ctrl } of this._inFlight.values()) {
        ctrl.abort(new Error("composer-predictions: service disposed"));
      }
      this._inFlight.clear();
      this._cache.clear();
    });
  }

  _evictSession(sessionId) {
    this._reads.get(sessionId)?.ctrl.abort();
    this._reads.delete(sessionId);
    const prefix = `${sessionId}:`;
    for (const key of Array.from(this._cache.keys())) {
      if (key.startsWith(prefix)) this._cache.delete(key);
    }
    const active = this._inFlight.get(sessionId);
    if (active) {
      active.ctrl.abort(new Error("composer-predictions: session disposed"));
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
      } catch {
        if (signal.aborted) break;
      }
    }
    throw FAILED;
  }

  async generate(request, signal) {
    // Only this boundary constructs wire errors. Never forward a reason or cause.
    try {
      return await this._generate(request, signal);
    } catch (failure) {
      if (failure === INVALID) throw new RemoteError("composerPredictions/invalid", "sessionId is required", {});
      if (signal?.aborted || failure === CANCELLED) throw new RemoteError("composerPredictions/cancelled", "Prediction cancelled", {});
      if (failure === TIMEOUT) throw new RemoteError("composerPredictions/timeout", "Prediction timed out", {});
      if (failure === NO_MODEL) throw new RemoteError("composerPredictions/no-model", "No active or default LLM route is configured", {});
      throw new RemoteError("composerPredictions/failed", "Prediction generation failed", {});
    }
  }

  async _generate(request, signal) {
    const sessionId = request?.sessionId;
    if (typeof sessionId !== "string" || !sessionId.trim()) {
      throw INVALID;
    }

    signal?.throwIfAborted();
    let sessionSource = this.ctx.sessions.get(sessionId);
    let read = this._reads.get(sessionId);
    if (sessionSource || request.forceRefresh) read?.ctrl.abort();
    let observation = null;
    let leaveRead;
    try {
      if (!sessionSource && this.ctx.sessionQuery?.observeSession) {
        // Share the observation, not the caller's language or cancellation.
        if (!read || read.ctrl.signal.aborted) {
          const ctrl = new AbortController();
          const observe = async () => this.ctx.sessionQuery.observeSession(sessionId, {
            signal: ctrl.signal, projectionMode: "none",
          });
          read = { ctrl, result: observe(), subscribers: 0, readers: 0 };
          this._reads.set(sessionId, read);
        }
        read.readers++;
        read.subscribers++;
        leaveRead = () => { if (--read.subscribers === 0) read.ctrl.abort(); };
        signal?.addEventListener('abort', leaveRead, { once: true });
        try {
          observation = await read.result;
        } catch (err) {
          if (read.ctrl.signal.aborted) throw CANCELLED;
          if (err?.code !== "SESSION_QUERY_SESSION_NOT_FOUND") throw FAILED;
        }
        signal?.throwIfAborted();
        if (read.ctrl.signal.aborted) throw CANCELLED;
        if (Array.isArray(observation?.events)) sessionSource = observation.events;
      }

      if (!sessionSource) {
        this._inFlight.get(sessionId)?.ctrl.abort();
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
      if (leaveRead) {
        signal?.removeEventListener('abort', leaveRead);
        if (!signal?.aborted) read.subscribers--;
        // Even cancelled readers await the handle; only the last disposes it.
        if (--read.readers === 0) {
          if (this._reads.get(sessionId) === read) this._reads.delete(sessionId);
        } else observation = null;
      }
      if (observation) {
        try {
          const cleanup = typeof observation[Symbol.dispose] === "function"
            ? observation[Symbol.dispose]() : observation.dispose?.();
          Promise.resolve(cleanup).catch(() => {});
        } catch {
          // Ignore observation disposal errors
        }
      }
    }

    if (!extracted.eligible || extracted.messages.length === 0) {
      // A user turn without a visible reply still supersedes the previous stream.
      this._inFlight.get(sessionId)?.ctrl.abort();
      return {
        eligible: false,
        turnSignature: extracted.turnSignature,
        language: extracted.language,
        cached: false,
        suggestions: [],
      };
    }

    signal?.throwIfAborted();
    if (request.language === 'zh' || request.language === 'en') extracted.language = request.language;
    const cacheKey = `${sessionId}:${extracted.turnSignature}:${extracted.language}`;
    let flight = this._inFlight.get(sessionId);
    if (flight && (flight.key !== cacheKey || request.forceRefresh)) {
      flight.ctrl.abort(new Error("composer-predictions: superseded by newer request"));
    }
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
      throw NO_MODEL;
    }

    if (!flight || flight.ctrl.signal.aborted) {
      flight = { key: cacheKey, ctrl: new AbortController(), subscribers: 0 };
      this._inFlight.set(sessionId, flight);
      flight.result = this._predict(request, extracted, candidateRoutes, cacheKey, flight.ctrl);
    }
    // An unmounted window must not cancel another window's identical request.
    flight.subscribers++;
    const leave = () => { if (--flight.subscribers === 0) flight.ctrl.abort(); };
    signal?.addEventListener('abort', leave, {once:true});
    try {
      const result = await flight.result;
      signal?.throwIfAborted();
      return result;
    } finally {
      signal?.removeEventListener('abort', leave);
      if (!signal?.aborted) flight.subscribers--;
      if (this._inFlight.get(sessionId) === flight) this._inFlight.delete(sessionId);
    }
  }

  async _predict(request, extracted, candidateRoutes, cacheKey, localCtrl) {
    const { sessionId } = request;
    const deadline = createDeadlineSignal(localCtrl.signal, this._config.timeoutMs);

    try {
      deadline.signal.throwIfAborted();
      const { system, userInput } = buildPredictionPrompt(
        extracted.messages,
        extracted.language,
        request.forceRefresh ? request.excludeLabels : []
      );

      const call = await this._prepareCallWithFallback(candidateRoutes, deadline.signal);
      deadline.signal.throwIfAborted();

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
    } catch {
      if (localCtrl.signal.aborted) throw CANCELLED;
      if (deadline.signal.aborted) throw TIMEOUT;
      throw FAILED;
    } finally {
      deadline.dispose();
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
