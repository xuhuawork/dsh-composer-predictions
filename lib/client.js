window.__ModuleLoader__.load({
  id: "dsh-composer-predictions",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const React = require("react");
    const jsxRuntime = require("react/jsx-runtime");
    const zod = require("zod");

    const { useEffect, useRef, useState, useCallback } = React;
    const { jsx, jsxs } = jsxRuntime;

    const STORAGE_ENABLED_KEY = "dsh-composer-predictions:enabled";
    const OVERWRITE_GUARD_MS = 5000;
    const STYLE_TAG_ID = "dsh-composer-predictions/style";

    // Inline minimal Typert RemoteInfo (matches @deepseek-ai/dsh-typert-protocol/remote-info)
    function isOptionalParam(param) {
      return param.source === "json" && param.acceptsUndefined === true;
    }

    class NamedInput {
      constructor(parameters, strict, z) {
        this.parameters = parameters;
        this.strict = strict;
        this.zod = z;
        this.schema = undefined;
      }
      codec(parameter) {
        return this.strict ? parameter.strictCodec : parameter.codec;
      }
      create = () =>
        (this.schema ??= this.zod.strictObject(
          Object.fromEntries(
            this.parameters.map((parameter) => {
              const value = this.codec(parameter).create();
              return [parameter.wire, isOptionalParam(parameter) ? value.optional() : value.nonoptional()];
            })
          )
        ));
    }

    class ResultValue {
      constructor(spec) {
        this.spec = spec;
      }
      get mode() {
        return this.spec.mode;
      }
      get typeSymbol() {
        return this.spec.typeSymbol;
      }
      get description() {
        return this.spec.description;
      }
      create() {
        return this.spec.create();
      }
    }

    class RemoteInfo {
      constructor(spec, z) {
        this.spec = spec;
        this.zod = z;
        this.index = undefined;
      }
      get package() {
        return this.spec.package;
      }
      get descriptors() {
        return this.resolve().descriptors;
      }
      get methods() {
        return this.resolve().methods;
      }
      resolve() {
        if (this.index !== undefined) return this.index;
        const descriptors = [];
        const methods = Object.create(null);
        for (const [endpoint, definition] of Object.entries(this.spec.methods)) {
          const sep = endpoint.indexOf("/");
          const namespace = endpoint.slice(0, sep);
          const method = endpoint.slice(sep + 1);
          const parameters = definition.parameters.map((parameter) => ({
            ...parameter,
            wire: parameter.wire ?? parameter.name,
          }));
          const descriptor = {
            ...definition,
            id: `${this.spec.package}#${endpoint}`,
            namespace,
            method,
            parameters,
            result: definition.result.description === undefined ? definition.result : new ResultValue(definition.result),
          };
          if (definition.invocation.kind === "direct") {
            const inputs = [];
            methods[endpoint] = Object.assign(descriptor, {
              input(options) {
                const strict = options?.strict === true;
                return (inputs[strict ? 1 : 0] ??= new NamedInput(parameters, strict, zod));
              },
              invoke(remote, input, signal) {
                const values = parameters.map((parameter) => input[parameter.wire]);
                if (definition.cancellation !== undefined) values.push(signal);
                const receiver = Reflect.get(remote, namespace);
                return Reflect.get(receiver, method).apply(receiver, values);
              },
            });
          }
          descriptors.push(descriptor);
        }
        return (this.index = { descriptors, methods });
      }
    }

    let reqSchemaCache;
    const reqSchema = () =>
      (reqSchemaCache ??= zod.object({
        sessionId: zod.string().min(1),
        forceRefresh: zod.boolean().optional(),
        excludeLabels: zod.array(zod.string()).max(12).optional(),
        fallbackLanguage: zod.enum(["zh", "en"]).optional(),
      }));

    let reqStrictSchemaCache;
    const reqStrictSchema = () =>
      (reqStrictSchemaCache ??= zod.strictObject({
        sessionId: zod.string().min(1),
        forceRefresh: zod.boolean().optional(),
        excludeLabels: zod.array(zod.string()).max(12).optional(),
        fallbackLanguage: zod.enum(["zh", "en"]).optional(),
      }));

    let resSchemaCache;
    const resSchema = () =>
      (resSchemaCache ??= zod.object({
        eligible: zod.boolean(),
        turnSignature: zod.string(),
        language: zod.enum(["zh", "en"]),
        cached: zod.boolean(),
        suggestions: zod.array(
          zod.object({
            intent: zod.enum(["ask", "refine", "action", "verify"]),
            label: zod.string(),
            prompt: zod.string(),
          })
        ),
      }));

    const TYPERT_REMOTE = new RemoteInfo(
      {
        package: "dsh-composer-predictions",
        methods: {
          "composerPredictions/generate": {
            service: "composerPredictions",
            description: "Generate up to four context-aware follow-up prompt drafts for a DeepSeek Harness session.",
            invocation: { kind: "direct" },
            parameters: [
              {
                name: "request",
                source: "json",
                codec: { mode: "strict", typeSymbol: "dsh-composer-predictions#GenerateRequest", create: reqSchema },
                strictCodec: { mode: "strict", typeSymbol: "dsh-composer-predictions#GenerateRequest", create: reqStrictSchema },
              },
            ],
            cancellation: { parameter: "signal" },
            result: {
              mode: "strict",
              typeSymbol: "dsh-composer-predictions#GenerateResult",
              create: resSchema,
            },
          },
        },
      },
      zod
    );

    const CSS_TEXT = `
.dsh-cp-root {
  box-sizing: border-box;
  width: calc(100% - var(--dsh-composer-side-clearance, 16px) * 2);
  max-width: var(--dsh-composer-card-max-width, 760px);
  margin: 0 auto 6px auto;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-family: inherit;
}
.dsh-cp-strip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border-radius: var(--dsw-radius-md, 10px);
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.22));
  background: color-mix(in srgb, var(--dsw-specific-input-major, #161b26) 72%, transparent);
  backdrop-filter: blur(12px) saturate(115%);
  -webkit-backdrop-filter: blur(12px) saturate(115%);
  min-height: 34px;
}
.dsh-cp-toggle {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  min-width: 28px;
  padding: 0 6px;
  border-radius: 7px;
  border: 0.5px solid transparent;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #8b949e);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
}
.dsh-cp-toggle:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
  color: var(--dsw-alias-label-primary, #e6edf3);
}
.dsh-cp-toggle[data-active="true"] {
  color: #4f86ff;
  background: rgba(79, 134, 255, 0.12);
  border-color: rgba(79, 134, 255, 0.28);
}
.dsh-cp-chips {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  transition: opacity 80ms ease;
}
.dsh-cp-chips[data-phase="fading"] {
  opacity: 0.25;
}
.dsh-cp-chip-wrap {
  position: relative;
  display: inline-flex;
}
.dsh-cp-chip {
  appearance: none;
  max-width: 100%;
  padding: 4px 10px;
  border-radius: 8px;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.24));
  background: var(--dsw-alias-interactive-bg-subtle, rgba(128, 128, 128, 0.08));
  color: var(--dsw-alias-label-primary, #e6edf3);
  font-size: 12.5px;
  line-height: 18px;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background 120ms ease, border-color 120ms ease, opacity 120ms ease;
}
.dsh-cp-chip:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.18));
  border-color: rgba(79, 134, 255, 0.45);
}
.dsh-cp-chip[data-armed="true"] {
  border-color: #f59e0b;
  background: rgba(245, 158, 11, 0.14);
}
.dsh-cp-chip:disabled {
  opacity: 0.55;
  cursor: wait;
}
.dsh-cp-tooltip {
  position: absolute;
  left: 0;
  bottom: calc(100% + 8px);
  z-index: 60;
  width: max-content;
  max-width: min(440px, 72vw);
  padding: 8px 11px;
  border-radius: 10px;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3));
  background: var(--dsw-specific-input-major, #161b26);
  color: var(--dsw-alias-label-primary, #e6edf3);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
  pointer-events: none;
  font-size: 12.5px;
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
}
.dsh-cp-tooltip-sub {
  margin-top: 4px;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, #8b949e);
}
.dsh-cp-status {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #8b949e);
  padding: 2px 4px;
}
.dsh-cp-refresh {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  appearance: none;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #8b949e);
  font-size: 12px;
  padding: 4px 7px;
  border-radius: 7px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 120ms ease, color 120ms ease;
}
.dsh-cp-refresh:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
  color: var(--dsw-alias-label-primary, #e6edf3);
}
.dsh-cp-refresh:disabled {
  opacity: 0.5;
  cursor: wait;
}
.dsh-cp-notice {
  font-size: 11.5px;
  line-height: 16px;
  padding: 3px 9px;
  border-radius: 7px;
  color: #d97706;
  background: rgba(245, 158, 11, 0.11);
  border: 0.5px solid rgba(245, 158, 11, 0.3);
}
@media (prefers-reduced-motion: reduce) {
  .dsh-cp-chips, .dsh-cp-chip, .dsh-cp-toggle, .dsh-cp-refresh {
    transition: none !important;
  }
}
`;

    function ensureStyleTag() {
      if (typeof document === "undefined") return;
      if (document.querySelector(`style[data-plugin-css="${STYLE_TAG_ID}"]`)) return;
      const tag = document.createElement("style");
      tag.dataset.plugin = "dsh-composer-predictions";
      tag.dataset.pluginCss = STYLE_TAG_ID;
      tag.textContent = CSS_TEXT;
      document.head.appendChild(tag);
    }

    function readEnabledPref() {
      try {
        const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_ENABLED_KEY) : null;
        return raw === null ? true : raw !== "false";
      } catch {
        return true;
      }
    }

    function writeEnabledPref(next) {
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(STORAGE_ENABLED_KEY, next ? "true" : "false");
        }
      } catch {
        // Ignore private browsing storage restrictions
      }
    }

    function detectBrowserLang() {
      try {
        const nav = typeof navigator !== "undefined" ? navigator.language || "" : "";
        return /^zh/i.test(nav) ? "zh" : "en";
      } catch {
        return "en";
      }
    }

    function prefersReducedMotion() {
      try {
        return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
      } catch {
        return false;
      }
    }

    function isMacPlatform() {
      try {
        return typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent || "");
      } catch {
        return false;
      }
    }

    function ComposerPredictionsBar({ sessionId, useInput, inputActions, useSession, generate }) {
      const [enabled, setEnabled] = useState(readEnabledPref);
      const [suggestions, setSuggestions] = useState([]);
      const [language, setLanguage] = useState(detectBrowserLang);
      const [loading, setLoading] = useState(false);
      const [fading, setFading] = useState(false);
      const [hoveredIdx, setHoveredIdx] = useState(-1);
      const [armed, setArmed] = useState(null);
      const [notice, setNotice] = useState("");
      const [errorMsg, setErrorMsg] = useState("");

      const draft = useInput ? useInput((s) => s?.draft ?? "") : "";
      const running = useSession ? useSession((s) => Boolean(s?.running)) : false;

      const activeAbortRef = useRef(null);
      const reqSeqRef = useRef(0);
      const prevRunningRef = useRef(running);
      const lastSessionRef = useRef(sessionId);
      const suggestionsRef = useRef(suggestions);
      suggestionsRef.current = suggestions;

      const isZh = language === "zh";

      const runGenerate = useCallback(
        async (forceRefresh) => {
          if (!enabled || !sessionId || running) return;
          if (activeAbortRef.current) {
            activeAbortRef.current.abort();
          }
          const ctrl = new AbortController();
          activeAbortRef.current = ctrl;
          const mySeq = ++reqSeqRef.current;
          const mySessionId = sessionId;

          setLoading(true);
          setErrorMsg("");
          setNotice("");
          setArmed(null);

          try {
            const excludeLabels = forceRefresh ? suggestionsRef.current.map((s) => s.label) : [];
            const res = await generate(
              {
                sessionId: mySessionId,
                forceRefresh: Boolean(forceRefresh),
                excludeLabels,
                fallbackLanguage: detectBrowserLang(),
              },
              ctrl.signal
            );

            // Strict session & request isolation: drop stale or superseded responses
            if (ctrl.signal.aborted || mySeq !== reqSeqRef.current || mySessionId !== lastSessionRef.current) {
              return;
            }

            if (res?.language === "zh" || res?.language === "en") {
              setLanguage(res.language);
            }

            const nextList = Array.isArray(res?.suggestions) ? res.suggestions : [];
            if (forceRefresh && suggestionsRef.current.length > 0 && nextList.length > 0 && !prefersReducedMotion()) {
              setFading(true);
              setTimeout(() => {
                if (mySeq !== reqSeqRef.current || mySessionId !== lastSessionRef.current) return;
                setSuggestions(nextList);
                setFading(false);
              }, 60);
            } else {
              setSuggestions(nextList);
            }
          } catch (err) {
            if (ctrl.signal.aborted || mySeq !== reqSeqRef.current || mySessionId !== lastSessionRef.current) {
              return;
            }
            setErrorMsg(err?.message || (isZh ? "预测生成失败，可点击重试" : "Prediction failed. Click to retry."));
          } finally {
            if (mySeq === reqSeqRef.current && mySessionId === lastSessionRef.current) {
              setLoading(false);
            }
          }
        },
        [enabled, sessionId, running, generate, isZh]
      );

      // Reset state cleanly on session switch
      useEffect(() => {
        lastSessionRef.current = sessionId;
        reqSeqRef.current += 1;
        if (activeAbortRef.current) {
          activeAbortRef.current.abort();
          activeAbortRef.current = null;
        }
        setSuggestions([]);
        setHoveredIdx(-1);
        setArmed(null);
        setNotice("");
        setErrorMsg("");
        setLoading(false);
        setFading(false);

        if (enabled && sessionId && !running) {
          runGenerate(false);
        }
      }, [sessionId]);

      // Trigger fresh check whenever an assistant turn finishes (running: true -> false)
      useEffect(() => {
        const wasRunning = prevRunningRef.current;
        prevRunningRef.current = running;
        if (running) {
          if (activeAbortRef.current) activeAbortRef.current.abort();
          setLoading(false);
          setArmed(null);
          setNotice("");
          return;
        }
        if (wasRunning && !running && enabled && sessionId) {
          runGenerate(false);
        }
      }, [running, enabled, sessionId, runGenerate]);

      // Clear expired 5s overwrite arm automatically
      useEffect(() => {
        if (!armed) return;
        const waitMs = Math.max(0, armed.expiresAt - Date.now());
        const t = setTimeout(() => {
          setArmed(null);
          setNotice("");
        }, waitMs + 20);
        return () => clearTimeout(t);
      }, [armed]);

      // Abort on unmount
      useEffect(() => {
        return () => {
          if (activeAbortRef.current) activeAbortRef.current.abort();
        };
      }, []);

      const handleChipClickRef = useRef(null);
      const runGenerateRef = useRef(runGenerate);
      runGenerateRef.current = runGenerate;

      // Global keyboard shortcuts: Alt/Option+1..4 inserts chip (respecting 5s overwrite guard), Alt/Option+R refreshes
      useEffect(() => {
        if (typeof window === "undefined" || !enabled || running || !sessionId) return;
        const onKeyDown = (e) => {
          if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
          if (e.code === "KeyR") {
            e.preventDefault();
            runGenerateRef.current(true);
            return;
          }
          const m = /^Digit([1-4])$/.exec(e.code || "");
          if (m) {
            const idx = Number(m[1]) - 1;
            const list = suggestionsRef.current;
            if (idx >= 0 && idx < list.length && handleChipClickRef.current) {
              e.preventDefault();
              handleChipClickRef.current(idx, list[idx]);
            }
          }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
      }, [enabled, running, sessionId]);

      const handleToggle = () => {
        const next = !enabled;
        setEnabled(next);
        writeEnabledPref(next);
        setArmed(null);
        setNotice("");
        setErrorMsg("");
        if (!next) {
          if (activeAbortRef.current) activeAbortRef.current.abort();
          setSuggestions([]);
          setLoading(false);
        } else if (sessionId && !running) {
          setTimeout(() => runGenerate(false), 0);
        }
      };

      const handleChipClick = (idx, item) => {
        if (loading || !inputActions || typeof inputActions.setDraft !== "function") return;
        const currentDraft = String(draft ?? "").trim();
        const nextPrompt = String(item.prompt ?? "").trim();
        if (!nextPrompt) return;

        const now = Date.now();
        const isDifferentDraft = currentDraft.length > 0 && currentDraft !== nextPrompt;
        if (isDifferentDraft && !(armed && armed.id === idx && now <= armed.expiresAt)) {
          setArmed({ id: idx, expiresAt: now + OVERWRITE_GUARD_MS });
          setNotice(
            isZh
              ? "输入框已有未发草稿：5 秒内再点一次该建议即可替换（绝不自动发送）"
              : "Unsent draft detected: click the same chip again within 5s to replace (never auto-sends)."
          );
          return;
        }

        // Write editable draft only — NEVER calls inputActions.submit()
        inputActions.setDraft(nextPrompt);
        setArmed(null);
        setNotice("");
      };
      handleChipClickRef.current = handleChipClick;

      const modKey = isMacPlatform() ? "⌥" : "Alt+";

      if (!sessionId) return null;

      // Stay ultra-compact when disabled or no eligible turns yet
      const hasChips = suggestions.length > 0;
      if (!running && enabled && !loading && !hasChips && !errorMsg) {
        return null;
      }

      return jsxs("div", {
        className: "dsh-cp-root",
        "data-composer-predictions": "true",
        children: [
          jsxs("div", {
            className: "dsh-cp-strip",
            children: [
              jsx("button", {
                type: "button",
                className: "dsh-cp-toggle",
                "data-active": enabled ? "true" : "false",
                title: enabled
                  ? isZh
                    ? "关闭下一步输入预测"
                    : "Pause composer predictions"
                  : isZh
                    ? "开启下一步输入预测"
                    : "Enable composer predictions",
                "aria-label": enabled
                  ? isZh
                    ? "关闭下一步输入预测"
                    : "Pause composer predictions"
                  : isZh
                    ? "开启下一步输入预测"
                    : "Enable composer predictions",
                "aria-pressed": enabled,
                onClick: handleToggle,
                children: jsxs("svg", {
                  width: 17,
                  height: 17,
                  viewBox: "0 0 24 24",
                  "aria-hidden": true,
                  focusable: "false",
                  children: [
                    jsx("path", {
                      d: "M3.25 5.3h7.7M7.1 5.3v16M3.25 21.3h7.7",
                      fill: "none",
                      stroke: "currentColor",
                      strokeWidth: 1.7,
                      strokeLinecap: "round",
                    }),
                    jsx("path", {
                      d: "M17.5 2.4Q18 5.45 21.15 5.95Q18 6.45 17.5 9.5Q17 6.45 13.85 5.95Q17 5.45 17.5 2.4Z",
                      fill: enabled ? "currentColor" : "none",
                      stroke: "currentColor",
                      strokeWidth: 0.9,
                      strokeLinejoin: "round",
                    }),
                  ],
                }),
              }),
              !enabled
                ? jsx("span", {
                    className: "dsh-cp-status",
                    children: isZh ? "输入预测已暂停" : "Composer predictions paused",
                  })
                : running
                  ? jsx("span", {
                      className: "dsh-cp-status",
                      children: isZh ? "等待回复完成后生成建议…" : "Waiting for reply to finish…",
                    })
                  : hasChips
                    ? jsx("div", {
                        className: "dsh-cp-chips",
                        "data-phase": fading ? "fading" : "ready",
                        children: suggestions.map((item, idx) =>
                          jsxs(
                            "div",
                            {
                              className: "dsh-cp-chip-wrap",
                              onMouseEnter: () => setHoveredIdx(idx),
                              onMouseLeave: () => setHoveredIdx((prev) => (prev === idx ? -1 : prev)),
                              children: [
                                hoveredIdx === idx
                                  ? jsxs("div", {
                                      className: "dsh-cp-tooltip",
                                      role: "tooltip",
                                      children: [
                                        jsx("div", { children: item.prompt }),
                                        jsx("div", {
                                          className: "dsh-cp-tooltip-sub",
                                          children: isZh
                                            ? `点击或按 ${modKey}${idx + 1} 填入输入框 · 可编辑后再发送`
                                            : `Click or press ${modKey}${idx + 1} to fill draft · Never auto-sends`,
                                        }),
                                      ],
                                    })
                                  : null,
                                jsx("button", {
                                  type: "button",
                                  className: "dsh-cp-chip",
                                  disabled: loading,
                                  "data-intent": item.intent,
                                  "data-armed": armed && armed.id === idx ? "true" : "false",
                                  onClick: () => handleChipClick(idx, item),
                                  onFocus: () => setHoveredIdx(idx),
                                  onBlur: () => setHoveredIdx((prev) => (prev === idx ? -1 : prev)),
                                  children: item.label,
                                }),
                              ],
                            },
                            `${idx}:${item.label}`
                          )
                        ),
                      })
                    : loading
                      ? jsx("span", {
                          className: "dsh-cp-status",
                          children: isZh ? "正在生成下一步建议…" : "Predicting next steps…",
                        })
                      : errorMsg
                        ? jsx("span", { className: "dsh-cp-status", children: errorMsg })
                        : null,
              enabled && !running
                ? jsxs("button", {
                    type: "button",
                    className: "dsh-cp-refresh",
                    disabled: loading,
                    title: isZh ? `换一组建议（${modKey}R）` : `Refresh suggestions (${modKey}R)`,
                    onClick: () => runGenerate(true),
                    children: [
                      jsx("svg", {
                        width: 13,
                        height: 13,
                        viewBox: "0 0 20 20",
                        fill: "none",
                        "aria-hidden": true,
                        focusable: "false",
                        children: jsx("path", {
                          d: "M15.6 7.6A6 6 0 1 0 16 11M15.7 3.8v4.4h-4.4",
                          stroke: "currentColor",
                          strokeWidth: 1.5,
                          strokeLinecap: "round",
                          strokeLinejoin: "round",
                        }),
                      }),
                      loading
                        ? isZh
                          ? "生成中…"
                          : "Refreshing…"
                        : isZh
                          ? "换一组"
                          : "New suggestions",
                    ],
                  })
                : null,
            ],
          }),
          notice ? jsx("div", { className: "dsh-cp-notice", role: "status", children: notice }) : null,
        ],
      });
    }

    const inject = ["remote", "slots"];

    function registerUi(ctx) {
      ensureStyleTag();
      const generate = async (request, signal) => {
        const result = await ctx.remote.composerPredictions.generate(request, signal);
        if (!result.ok) throw result.error;
        return result.value;
      };
      ctx.slots.inject("conversation.input.dock", () =>
        ctx.slots.register(
          {
            name: "conversation.input.dock",
            id: "composer-predictions",
            order: 30,
            inject: () => ({ generate }),
          },
          ComposerPredictionsBar
        )
      );
    }

    async function apply(ctx) {
      const unmountRemote = await ctx.remote.$mount(TYPERT_REMOTE);
      const ui = ctx.inject(["remote.composerPredictions", "slots"], (child) => registerUi(child));
      try {
        await ui;
      } catch (err) {
        await ui.dispose();
        await unmountRemote();
        throw err;
      }
      return async () => {
        await ui.dispose();
        await unmountRemote();
      };
    }

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  },
});
