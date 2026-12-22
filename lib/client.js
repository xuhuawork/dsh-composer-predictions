window.__ModuleLoader__.load({
  id: "dsh-composer-predictions",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const React = require("react");
    const jsxRuntime = require("react/jsx-runtime");
    const zod = require("zod");

    const { useEffect, useLayoutEffect, useRef, useState, useCallback } = React;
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
  margin: 0 auto 8px auto;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-family: inherit;
  container-type: inline-size;
  container-name: dsh-cp;
  /* Inherit DSH's neutral foreground and surfaces in both themes; do not
     borrow the provider's blue branding for composer controls. */
  --dsh-cp-ink: var(--dsw-alias-label-primary, #4b5563);
  --dsh-cp-muted: var(--dsw-alias-label-secondary, #6b7280);
  --dsh-cp-accent: var(--dsw-alias-label-secondary, #6b7280);
  --dsh-cp-surface: var(--dsw-specific-input-major, Canvas);
}
.dsh-cp-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  padding: 0 2px;
  min-height: 26px;
  background: transparent;
  border: none;
}
.dsh-cp-toggle {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary, #8b949e));
  cursor: pointer;
  transition: background-color 180ms cubic-bezier(0.22, 1, 0.36, 1), color 180ms cubic-bezier(0.22, 1, 0.36, 1), transform 140ms cubic-bezier(0.22, 1, 0.36, 1);
}
.dsh-cp-toggle:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
  color: var(--dsw-alias-label-primary, currentColor);
}
.dsh-cp-toggle:active {
  transform: scale(0.92);
}
.dsh-cp-toggle[data-active="true"] {
  color: var(--dsh-cp-muted);
  background: var(--dsw-alias-interactive-bg-subtle, rgba(128, 128, 128, 0.08));
}
.dsh-cp-toggle[data-active="true"]:hover {
  color: var(--dsh-cp-ink);
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
}
.dsh-cp-toggle svg {
  filter: drop-shadow(0 0 0 transparent);
  transition: filter 200ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
.dsh-cp-toggle[data-active="true"] svg {
  filter: drop-shadow(0 0 2px color-mix(in srgb, currentColor 16%, transparent));
}
.dsh-cp-toggle[data-active="true"] .dsh-cp-sparkle {
  transform-box: fill-box;
  transform-origin: center;
  transform: scale(1);
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}
.dsh-cp-toggle[data-active="false"] .dsh-cp-sparkle {
  transform-box: fill-box;
  transform-origin: center;
  transform: scale(0.84);
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.dsh-cp-chips {
  position: relative;
  width: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 5px;
  transition: opacity 90ms cubic-bezier(0.22, 1, 0.36, 1), transform 120ms cubic-bezier(0.22, 1, 0.36, 1);
}
.dsh-cp-chips[data-phase="fading"] {
  opacity: 0.22;
  transform: translateY(2px);
}
.dsh-cp-chips[data-refreshing="true"] .dsh-cp-chip {
  animation: dsh-cp-breathe 1.3s ease-in-out infinite;
}
/* One visual highlight travels between cards without changing their focus or hit areas. */
.dsh-cp-glider {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
  pointer-events: none;
  box-sizing: border-box;
  border-radius: 10px;
  /* Native hover and keyboard focus own the settled state; the moving
     decoration never draws a duplicate permanent frame around the card. */
  border: none;
  background: transparent;
  box-shadow: none;
  opacity: 0;
  transition: opacity 125ms ease;
}
.dsh-cp-glider[data-visible="true"] {
  opacity: 1;
}
.dsh-cp-glider[data-glide="true"] {
  transition: opacity 125ms ease,
    transform 270ms cubic-bezier(0.32, 0.72, 0.25, 1),
    width 270ms cubic-bezier(0.32, 0.72, 0.25, 1),
    height 270ms cubic-bezier(0.32, 0.72, 0.25, 1);
}
/* A short neutral halo peaks while the highlight is moving, never at rest.
   Its keyed child restarts on a new target and cannot intercept pointer input. */
.dsh-cp-travel-aura {
  position: absolute;
  inset: -1px;
  border-radius: inherit;
  /* A soft top/bottom sweep travels over the grid, without two sharp
     vertical strokes passing through text during horizontal movement. */
  border-block: 1px solid color-mix(in srgb, var(--dsh-cp-accent) 82%, transparent);
  background: linear-gradient(to bottom,
    color-mix(in srgb, var(--dsh-cp-accent) 8%, transparent),
    transparent 22%, transparent 78%,
    color-mix(in srgb, var(--dsh-cp-accent) 8%, transparent));
  box-shadow: 0 -2px 8px color-mix(in srgb, var(--dsh-cp-accent) 18%, transparent),
    0 3px 10px color-mix(in srgb, var(--dsh-cp-accent) 21%, transparent);
  opacity: 0;
  pointer-events: none;
  animation: dsh-cp-travel 270ms linear both;
}
@keyframes dsh-cp-travel {
  0% { opacity: 0; transform: scale(1); }
  28% { opacity: 0.85; transform: scale(1.006, 1.06); }
  60% { opacity: 0.55; transform: scale(1.003, 1.025); }
  100% { opacity: 0; transform: scale(1); }
}
@media (forced-colors: active) {
  .dsh-cp-glider { display: none; }
  .dsh-cp-chip:focus-visible, .dsh-cp-toggle:focus-visible, .dsh-cp-refresh:focus-visible { outline: 2px solid Highlight; }
}
.dsh-cp-chip-wrap {
  position: relative;
  display: flex;
  min-width: 0;
}
.dsh-cp-chip {
  appearance: none;
  width: 100%;
  min-width: 0;
  min-height: 34px;
  padding: 6px 10px;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  text-align: left;
  border-radius: 10px;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.22));
  background: var(--dsh-cp-surface);
  color: var(--dsw-alias-label-secondary, #525866);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 450;
  line-height: 1.42;
  letter-spacing: -0.005em;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03);
  cursor: pointer;
  will-change: transform, opacity;
  transition: background-color 180ms cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms cubic-bezier(0.22, 1, 0.36, 1), color 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms cubic-bezier(0.22, 1, 0.36, 1), transform 160ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease;
  animation: dsh-cp-enter 220ms cubic-bezier(0.22, 1, 0.36, 1) var(--dsh-cp-delay, 0ms) backwards;
}
.dsh-cp-chip-text {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  text-overflow: ellipsis;
  word-break: break-word;
}
.dsh-cp-chip:hover:not(:disabled),
.dsh-cp-chip[data-selected="true"]:not(:disabled) {
  color: var(--dsw-alias-label-primary, currentColor);
  border-color: color-mix(in srgb, var(--dsh-cp-accent) 52%, var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.24)));
  background: color-mix(in srgb, var(--dsh-cp-accent) 5%, var(--dsh-cp-surface));
  box-shadow: 0 3px 10px color-mix(in srgb, var(--dsh-cp-accent) 9%, transparent);
}
.dsh-cp-chip[data-selected="true"]:not(:disabled) {
  box-shadow: 0 3px 10px color-mix(in srgb, var(--dsh-cp-accent) 9%, transparent);
}
.dsh-cp-chip:active:not(:disabled) {
  transform: translateY(0) scale(0.985);
  transition-duration: 85ms;
}
.dsh-cp-chip:focus-visible,
.dsh-cp-toggle:focus-visible,
.dsh-cp-refresh:focus-visible {
  outline: 1px solid var(--dsh-cp-ink);
  outline-offset: 1px;
}
.dsh-cp-chip[data-armed="true"] {
  border-color: rgba(245, 158, 11, 0.68);
  background: color-mix(in srgb, #f59e0b 11%, var(--dsh-cp-surface));
  color: var(--dsw-alias-label-primary, currentColor);
  box-shadow: 0 2px 10px rgba(245, 158, 11, 0.18);
}
.dsh-cp-chip:disabled {
  cursor: wait;
}
.dsh-cp-tooltip {
  position: absolute;
  left: 0;
  bottom: calc(100% + 8px);
  z-index: 60;
  width: max-content;
  max-width: min(400px, 85cqi);
  padding: 9px 12px;
  border-radius: 11px;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.24));
  background: color-mix(in srgb, var(--dsh-cp-surface) 96%, transparent);
  backdrop-filter: blur(16px) saturate(130%);
  -webkit-backdrop-filter: blur(16px) saturate(130%);
  color: var(--dsw-alias-label-primary, #1f2329);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.12), 0 2px 6px rgba(0, 0, 0, 0.05);
  pointer-events: none;
  font-size: 12.5px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
  opacity: 0;
  visibility: hidden;
  transform: translateY(5px) scale(0.985);
  transform-origin: bottom left;
  transition: opacity 100ms ease, transform 120ms ease, visibility 0s linear 100ms;
}
.dsh-cp-tooltip[data-align="right"] {
  left: auto;
  right: 0;
  transform-origin: bottom right;
}
.dsh-cp-tooltip[data-open="true"] {
  opacity: 1;
  visibility: visible;
  transform: translateY(0) scale(1);
  /* Let the moving focus lead; a deliberate pause reveals the instruction. */
  transition: opacity 140ms ease 155ms, transform 160ms cubic-bezier(0.22, 1, 0.36, 1) 155ms, visibility 0s linear 155ms;
}
.dsh-cp-tooltip[data-compact="true"] {
  padding: 6px 10px;
}
.dsh-cp-tooltip-sub {
  margin-top: 7px;
  padding-top: 6px;
  border-top: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.18));
  font-size: 11px;
  line-height: 1.35;
  color: var(--dsw-alias-label-secondary, #8b949e);
}
.dsh-cp-tooltip[data-compact="true"] .dsh-cp-tooltip-sub {
  margin-top: 0;
  padding-top: 0;
  border-top: none;
}
.dsh-cp-skeletons {
  width: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 5px;
  animation: dsh-cp-fade 180ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.dsh-cp-skeleton {
  height: 38px;
  border-radius: 10px;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.16));
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--dsw-alias-interactive-bg-subtle, rgba(128, 128, 128, 0.08)) 80%, transparent) 0%,
    color-mix(in srgb, var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.18)) 95%, transparent) 50%,
    color-mix(in srgb, var(--dsw-alias-interactive-bg-subtle, rgba(128, 128, 128, 0.08)) 80%, transparent) 100%
  );
  background-size: 220% 100%;
  animation: dsh-cp-shimmer 1.35s ease-in-out infinite;
}
.dsh-cp-status {
  font-size: 12px;
  line-height: 26px;
  color: var(--dsw-alias-label-secondary, #8b949e);
  padding: 0 4px;
  animation: dsh-cp-fade 180ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.dsh-cp-refresh {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  appearance: none;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary, #8b949e));
  font-family: inherit;
  font-size: 12px;
  height: 26px;
  padding: 0 8px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 180ms cubic-bezier(0.22, 1, 0.36, 1), color 180ms cubic-bezier(0.22, 1, 0.36, 1), transform 120ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease;
}
.dsh-cp-refresh:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
  color: var(--dsw-alias-label-primary, currentColor);
}
.dsh-cp-refresh:active:not(:disabled) {
  transform: scale(0.94);
}
.dsh-cp-refresh:disabled {
  opacity: 0.62;
  cursor: wait;
}
.dsh-cp-refresh[data-loading="true"] svg {
  animation: dsh-cp-spin 950ms cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
}
.dsh-cp-notice {
  align-self: flex-start;
  font-size: 11.5px;
  line-height: 16px;
  padding: 4px 12px;
  border-radius: 999px;
  color: #b45309;
  background: rgba(245, 158, 11, 0.11);
  border: 0.5px solid rgba(245, 158, 11, 0.34);
  animation: dsh-cp-enter 180ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
@container dsh-cp (min-width: 500px) {
  .dsh-cp-chips[data-count="2"],
  .dsh-cp-chips[data-count="4"],
  .dsh-cp-skeletons {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
  }
  .dsh-cp-chip {
    padding: 7px 11px;
  }
}
@container dsh-cp (min-width: 660px) {
  .dsh-cp-chips[data-count="3"] {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
  }
}
@keyframes dsh-cp-enter {
  from { opacity: 0; transform: translateY(4px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes dsh-cp-fade {
  from { opacity: 0; transform: translateX(-3px); }
  to { opacity: 1; transform: translateX(0); }
}
@keyframes dsh-cp-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
@keyframes dsh-cp-breathe {
  0%, 100% { opacity: 0.52; }
  50% { opacity: 0.78; }
}
@keyframes dsh-cp-spin {
  to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-cp-bar, .dsh-cp-chips, .dsh-cp-glider, .dsh-cp-chip, .dsh-cp-toggle, .dsh-cp-toggle svg, .dsh-cp-sparkle, .dsh-cp-refresh, .dsh-cp-tooltip, .dsh-cp-notice, .dsh-cp-refresh svg, .dsh-cp-skeleton, .dsh-cp-skeletons, .dsh-cp-status {
    transition: none !important;
    animation: none !important;
  }
  .dsh-cp-chip, .dsh-cp-toggle:active { transform: none !important; }
  .dsh-cp-travel-aura { display: none; animation: none !important; }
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

    function getScopedEditor(seat) {
      if (!seat) return null;
      const editors = [...seat.querySelectorAll('[data-composer-input][contenteditable="true"]')]
        .filter((editor) => editor.closest("[data-composer-seat]") === seat);
      return editors.length === 1 ? editors[0] : null;
    }

    function hasVisibleComposerPopup(doc) {
      const overlays = doc.querySelectorAll('[role="dialog"], [role="listbox"], [role="menu"], [role="combobox"][aria-expanded="true"]');
      return [...overlays].some((node) => {
        if (node.closest('[hidden], [aria-hidden="true"]')) return false;
        const rect = node.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && doc.defaultView?.getComputedStyle(node).visibility !== "hidden";
      });
    }

    function getVerticalCardIndex(cards, index, direction) {
      const centers = cards.map((card) => {
        const rect = card.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      });
      const { x, y } = centers[index];
      return centers
        .map((point, candidate) => ({ candidate, dx: Math.abs(point.x - x), dy: direction * (point.y - y) }))
        .filter((point) => point.dy > 6)
        .sort((a, b) => Math.abs(a.dy - b.dy) > 6 ? a.dy - b.dy : a.dx - b.dx)[0]?.candidate ?? -1;
    }

    // Kept in sync with core.js: DSH serves this self-contained ModuleLoader bundle.
    function resolveShortcutAction(event, chipCount, nav = null) {
      if (!event || nav?.from !== "card" || nav.blocked || event.defaultPrevented ||
          event.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey ||
          event.metaKey || event.shiftKey) return null;
      const { cardIndex, vertical, canReturn, enterArmed } = nav;
      if (cardIndex < 0 || cardIndex >= chipCount) return null;
      const key = event.key || event.code;
      if (event.type === "keyup") {
        return key === "Enter" && enterArmed ? { type: "select", index: cardIndex } : null;
      }
      if (key === "Enter") return { type: event.repeat ? "ignore" : "arm" };
      if (key === "Escape" && canReturn) return { type: "dismiss" };
      if (key === "Home") return { type: "focus", index: 0 };
      if (key === "End") return { type: "focus", index: chipCount - 1 };
      if ((key === "ArrowUp" || key === "ArrowDown") && vertical >= 0) return { type: "focus", index: vertical };
      if (key === "ArrowLeft" || key === "ArrowRight") {
        const step = key === "ArrowLeft" ? -1 : 1;
        return { type: "focus", index: (cardIndex + step + chipCount) % chipCount };
      }
      return null;
    }

    function ComposerPredictionsBar({ sessionId, useInput, inputActions, useSession, generate }) {
      const [enabled, setEnabled] = useState(readEnabledPref);
      const [suggestions, setSuggestions] = useState([]);
      const [eligible, setEligible] = useState(null);
      const [batchId, setBatchId] = useState(0);
      const [language, setLanguage] = useState(detectBrowserLang);
      const [loading, setLoading] = useState(false);
      const [fading, setFading] = useState(false);
      const [hoveredIdx, setHoveredIdx] = useState(-1);
      const [hoveredOverflow, setHoveredOverflow] = useState(false);
      const [selectedIdx, setSelectedIdx] = useState(-1);
      const [pointerCard, setPointerCard] = useState(null);
      const [glider, setGlider] = useState(null);
      const gridRef = useRef(null);
      const [armed, setArmed] = useState(null);
      const [notice, setNotice] = useState("");
      const [errorMsg, setErrorMsg] = useState("");

      const draft = useInput ? useInput((s) => s?.draft ?? "") : "";
      const running = useSession ? useSession((s) => Boolean(s?.running)) : false;

      const activeAbortRef = useRef(null);
      const reqSeqRef = useRef(0);
      const prevRunningRef = useRef(running);
      const lastSessionRef = useRef(sessionId);
      const chipTextRefs = useRef([]);
      const enabledRef = useRef(enabled);
      enabledRef.current = enabled;
      const suggestionsRef = useRef(suggestions);
      suggestionsRef.current = suggestions;

      const isZh = language === "zh";

      const isChipClamped = useCallback((idx) => {
        const el = chipTextRefs.current[idx];
        return Boolean(el && el.scrollHeight > el.clientHeight + 1);
      }, []);

      const runGenerate = useCallback(
        async (forceRefresh, allowOverride = false) => {
          if ((!allowOverride && !enabledRef.current) || !sessionId || running) return;
          if (activeAbortRef.current) {
            activeAbortRef.current.abort();
          }
          const ctrl = new AbortController();
          activeAbortRef.current = ctrl;
          const mySeq = ++reqSeqRef.current;
          const mySessionId = sessionId;

          setLoading(true);
          setPointerCard(null);
          setErrorMsg("");
          setNotice("");
          setArmed(null);
          setSelectedIdx(-1);
          setHoveredIdx(-1);
          setHoveredOverflow(false);

          try {
            const excludeLabels = forceRefresh
              ? suggestionsRef.current.map((s) => s.prompt || s.label).filter(Boolean)
              : [];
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

            const isEligible = res?.eligible !== false;
            setEligible(isEligible);
            const nextList = Array.isArray(res?.suggestions) ? res.suggestions : [];

            if (forceRefresh && suggestionsRef.current.length > 0 && nextList.length > 0 && !prefersReducedMotion()) {
              setFading(true);
              setTimeout(() => {
                if (mySeq !== reqSeqRef.current || mySessionId !== lastSessionRef.current) return;
                setSuggestions(nextList);
                setBatchId((b) => b + 1);
                setFading(false);
              }, 80);
            } else {
              setSuggestions(nextList);
              if (nextList.length > 0) setBatchId((b) => b + 1);
            }
          } catch (err) {
            if (ctrl.signal.aborted || mySeq !== reqSeqRef.current || mySessionId !== lastSessionRef.current) {
              return;
            }
            setEligible(true);
            setErrorMsg(err?.message || (isZh ? "预测生成失败，可点击重试" : "Prediction failed. Click to retry."));
          } finally {
            if (mySeq === reqSeqRef.current && mySessionId === lastSessionRef.current) {
              setLoading(false);
            }
          }
        },
        [sessionId, running, generate, isZh]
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
        setPointerCard(null);
        setEligible(null);
        setHoveredIdx(-1);
        setSelectedIdx(-1);
        setArmed(null);
        setNotice("");
        setErrorMsg("");
        setLoading(false);
        setFading(false);

        if (enabledRef.current && sessionId && !running) {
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
        if (wasRunning && !running && enabledRef.current && sessionId) {
          runGenerate(false);
        }
      }, [running, sessionId, runGenerate]);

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

      const runGenerateRef = useRef(runGenerate);
      runGenerateRef.current = runGenerate;

      const [rootNode, setRootNode] = useState(null);
      const draftRev = useInput ? useInput((s) => s?.draftRev) : undefined;
      const hasAttachments = useInput ? useInput((s) => Boolean(s?.attachmentIds?.length)) : false;
      const hasReferences = useInput ? useInput((s) => Boolean(s?.occurrences?.length)) : false;
      const phase = useInput ? useInput((s) => s?.phase ?? "plain") : "plain";
      const pendingEnter = useRef(null);

      useEffect(() => {
        setSelectedIdx(-1);
        setArmed(null);
        setNotice("");
      }, [sessionId, draft, draftRev, hasAttachments, hasReferences]);

      // Use layout boxes, not animated button bounds: no measuring transforms or reading the host page.
      const glideIndex = pointerCard?.batch === batchId ? pointerCard.index : selectedIdx;
      useLayoutEffect(() => {
        const grid = gridRef.current;
        const slot = grid?.children[glideIndex];
        if (!grid || !slot?.classList.contains("dsh-cp-chip-wrap") || !enabled || running || loading || fading) {
          setGlider((prev) => prev?.visible ? { ...prev, visible: false, glide: false } : prev);
          return;
        }
        const measure = () => {
          const next = {
            x: slot.offsetLeft, y: slot.offsetTop, width: slot.offsetWidth, height: slot.offsetHeight,
            batch: batchId, index: glideIndex, visible: true,
          };
          setGlider((prev) => {
            if (prev?.visible && Object.keys(next).every((key) => prev[key] === next[key])) return prev;
            return { ...next, glide: Boolean(prev?.visible && prev.batch === batchId && prev.index !== glideIndex) };
          });
        };
        measure();
        const Observer = grid.ownerDocument.defaultView?.ResizeObserver;
        if (!Observer) return;
        const observer = new Observer(measure);
        observer.observe(grid);
        for (const card of grid.querySelectorAll(".dsh-cp-chip-wrap")) observer.observe(card);
        return () => observer.disconnect();
      }, [batchId, glideIndex, enabled, running, loading, fading, suggestions.length]);

      // Handle keys only inside our own card grid. Never intercept the host editor.
      const handleGridKey = (event) => {
        const grid = event.currentTarget;
        const target = event.target.closest?.("button[data-dsh-cp-card]");
        const cards = [...grid.querySelectorAll("button[data-dsh-cp-card]:enabled")];
        const cardIndex = cards.indexOf(target);
        const editor = getScopedEditor(rootNode?.closest("[data-composer-seat]"));
        const pending = pendingEnter.current;
        if (event.type === "keyup" || event.key !== "Enter") {
          pendingEnter.current = null;
        }
        if (cardIndex < 0) return;
        const action = resolveShortcutAction(event, cards.length, {
          from: "card", cardIndex, canReturn: Boolean(editor),
          blocked: loading || fading || running || !enabled || phase !== "plain" || hasAttachments || hasReferences ||
            Boolean(editor?.closest("[data-composer-composing]")) ||
            hasVisibleComposerPopup(grid.ownerDocument),
          enterArmed: pending?.card === target && pending.sessionId === sessionId &&
            pending.batchId === batchId && pending.draft === draft && pending.draftRev === draftRev &&
            grid.ownerDocument.activeElement === target,
          vertical: /^Arrow(?:Up|Down)$/.test(event.key)
            ? getVerticalCardIndex(cards, cardIndex, event.key === "ArrowUp" ? -1 : 1) : -1,
        });
        // Cancel native button activation even on repeat; never move editor focus
        // before Enter is released, and do not activate if focus or context changed.
        if (!action) {
          if (event.key === "Enter" && !event.isComposing && event.keyCode !== 229) {
            event.preventDefault();
            event.stopPropagation();
            pendingEnter.current = null;
          }
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        switch (action.type) {
          case "arm": pendingEnter.current = { card: target, sessionId, batchId, draft, draftRev }; break;
          case "focus": cards[action.index]?.focus(); break;
          case "select": target.click(); break;
          case "dismiss": editor?.focus(); break;
        }
      };

      const handleToggle = () => {
        setPointerCard(null);
        const next = !enabledRef.current;
        enabledRef.current = next;
        setEnabled(next);
        writeEnabledPref(next);
        setHoveredIdx(-1);
        setSelectedIdx(-1);
        setArmed(null);
        setNotice("");
        setErrorMsg("");
        if (!next) {
          if (activeAbortRef.current) {
            activeAbortRef.current.abort();
            activeAbortRef.current = null;
          }
          setLoading(false);
          setFading(false);
        } else if (sessionId && !running) {
          if (suggestionsRef.current.length > 0) {
            // Instant buttery restore of already-generated chips for this turn
            setBatchId((b) => b + 1);
          } else {
            runGenerateRef.current(false, true);
          }
        }
      };

      const handleChipClick = (idx, item) => {
        if (loading || fading || running || !inputActions || typeof inputActions.setDraft !== "function") return false;
        if (phase !== "plain" || hasAttachments || hasReferences || getScopedEditor(rootNode?.closest("[data-composer-seat]"))?.hasAttribute("data-composer-composing")) {
          setArmed(null);
          setNotice(isZh
            ? "为保留附件、引用或正在输入的内容，这条建议没有写入草稿。"
            : "Suggestion not inserted so attachments, references, or active input stay intact.");
          return false;
        }
        const rawDraft = String(draft ?? "");
        const currentDraft = rawDraft;
        const nextPrompt = String(item.prompt ?? "").trim();
        if (!nextPrompt) return;

        const now = Date.now();
        const isDifferentDraft = currentDraft.length > 0 && currentDraft !== nextPrompt;
        const confirmed = armed && armed.id === idx && armed.prompt === nextPrompt &&
          armed.sessionId === sessionId && armed.draft === rawDraft && armed.revision === draftRev && now <= armed.expiresAt;
        if (isDifferentDraft && !confirmed) {
          setArmed({ id: idx, prompt: nextPrompt, sessionId, draft: rawDraft, revision: draftRev, expiresAt: now + OVERWRITE_GUARD_MS });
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
        return true;
      };

      if (!sessionId) return null;

      // Only hide cleanly on brand-new / ineligible empty sessions
      const hasChips = suggestions.length > 0;
      if (!running && enabled && eligible === false && !loading && !hasChips && !errorMsg) {
        return null;
      }

      const statusText = !enabled
        ? isZh
          ? "输入预测已暂停"
          : "Composer predictions paused"
        : running
          ? isZh
            ? "等待回复完成后生成建议…"
            : "Waiting for reply to finish…"
          : !hasChips && !loading && errorMsg
            ? errorMsg
            : "";

      return jsxs("div", {
        className: "dsh-cp-root",
        ref: setRootNode,
        "data-composer-predictions": "true",
        children: [
          jsxs("div", {
            className: "dsh-cp-bar",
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
                  width: 16,
                  height: 16,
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
                      className: "dsh-cp-sparkle",
                      d: "M17.5 2.4Q18 5.45 21.15 5.95Q18 6.45 17.5 9.5Q17 6.45 13.85 5.95Q17 5.45 17.5 2.4Z",
                      fill: enabled ? "currentColor" : "none",
                      stroke: "currentColor",
                      strokeWidth: 0.9,
                      strokeLinejoin: "round",
                    }),
                  ],
                }),
              }),
              statusText
                ? jsx("span", {
                    className: "dsh-cp-status",
                    children: statusText,
                  })
                : null,
              enabled && !running
                ? jsxs("button", {
                    type: "button",
                    className: "dsh-cp-refresh",
                    "data-loading": loading ? "true" : "false",
                    disabled: loading,
                    title: isZh ? "换一组建议" : "Refresh suggestions",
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
          enabled && !running && hasChips
            ? jsx("div", {
                className: "dsh-cp-chips",
                ref: gridRef,
                onPointerOver: (event) => {
                  if (event.pointerType === "touch" || loading || fading) return;
                  const slot = event.target.closest?.(".dsh-cp-chip-wrap");
                  const index = slot?.parentElement === event.currentTarget
                    ? [...event.currentTarget.children].indexOf(slot) : -1;
                  setPointerCard((prev) => prev?.batch === batchId && prev.index === index
                    ? prev : index < 0 ? null : { batch: batchId, index });
                },
                onPointerLeave: () => setPointerCard(null),
                onKeyDownCapture: handleGridKey,
                onKeyUpCapture: handleGridKey,
                onCompositionStart: () => { pendingEnter.current = null; },
                "data-count": String(suggestions.length),
                "data-phase": fading ? "fading" : "ready",
                "data-refreshing": loading ? "true" : "false",
                children: [...suggestions.map((item, idx) => {
                  const displayText = item.prompt || item.label;
                  const isKeyboardActive = selectedIdx === idx;
                  const isClamped =
                    hoveredIdx === idx ? hoveredOverflow : isKeyboardActive ? isChipClamped(idx) : false;
                  // Pointer navigation temporarily takes precedence; never show
                  // the old keyboard hint and a different hover preview together.
                  const hasPointerTarget = pointerCard?.batch === batchId;
                  const tooltipOpen = !loading && (hasPointerTarget
                    ? pointerCard.index === idx && hoveredIdx === idx && hoveredOverflow
                    : isKeyboardActive);
                  const alignRight = suggestions.length === 3 ? idx === 2 : idx % 2 === 1;
                  return jsxs(
                    "div",
                    {
                      className: "dsh-cp-chip-wrap",
                      onMouseEnter: () => {
                        setHoveredIdx(idx);
                        setHoveredOverflow(isChipClamped(idx));
                      },
                      onMouseLeave: () => {
                        setHoveredIdx((prev) => (prev === idx ? -1 : prev));
                        setHoveredOverflow(false);
                      },
                      children: [
                        jsxs("div", {
                          className: "dsh-cp-tooltip",
                          "data-align": alignRight ? "right" : "left",
                          "data-compact": isClamped ? "false" : "true",
                          "data-open": tooltipOpen ? "true" : "false",
                          role: "tooltip",
                          children: [
                            isClamped ? jsx("div", { children: displayText }) : null,
                            jsx("div", {
                              className: "dsh-cp-tooltip-sub",
                              children: isZh
                                ? "方向键选卡 · 松开 Enter 或点击填入草稿"
                                : "Arrows select · Release Enter or click to fill",
                            }),
                          ],
                        }),
                        jsx("button", {
                          type: "button",
                          className: "dsh-cp-chip",
                          "data-dsh-cp-card": "",
                          style: { "--dsh-cp-delay": `${idx * 24}ms` },
                          disabled: loading,
                          title: isZh
                            ? "点击填入草稿"
                            : "Click to fill draft",
                          "data-intent": item.intent,
                          "data-selected": isKeyboardActive ? "true" : "false",
                          "data-armed": armed && armed.id === idx ? "true" : "false",
                          onClick: () => {
                            if (handleChipClick(idx, item)) {
                              setSelectedIdx(-1);
                              getScopedEditor(rootNode?.closest("[data-composer-seat]"))?.focus();
                            }
                          },
                          onFocus: () => {
                            setPointerCard(null);
                            setSelectedIdx(idx);
                            setHoveredIdx(idx);
                            setHoveredOverflow(isChipClamped(idx));
                          },
                          onBlur: (event) => {
                            pendingEnter.current = null;
                            const next = event.relatedTarget;
                            if (!next?.matches?.("button[data-dsh-cp-card]") || !gridRef.current?.contains(next)) {
                              setSelectedIdx((prev) => (prev === idx ? -1 : prev));
                            }
                            setHoveredIdx((prev) => (prev === idx ? -1 : prev));
                            setHoveredOverflow(false);
                          },
                          children: jsx("span", {
                            className: "dsh-cp-chip-text",
                            ref: (el) => {
                              chipTextRefs.current[idx] = el;
                            },
                            children: displayText,
                          }),
                        }),
                      ],
                    },
                    `${batchId}:${idx}:${item.label}`
                  );
                }), jsx("span", {
                  className: "dsh-cp-glider",
                  "aria-hidden": true,
                  "data-visible": glider?.visible && glider.batch === batchId ? "true" : "false",
                  "data-glide": glider?.glide && glider.batch === batchId ? "true" : "false",
                  style: glider ? {
                    transform: `translate3d(${glider.x}px, ${glider.y}px, 0)`,
                    width: glider.width,
                    height: glider.height,
                  } : undefined,
                  children: glider?.visible && glider.glide && glider.batch === batchId
                    ? jsx("span", { className: "dsh-cp-travel-aura" }, `travel:${glider.batch}:${glider.index}`)
                    : null,
                }, "glider")],
              })
            : enabled && !running && loading
              ? jsxs("div", {
                  className: "dsh-cp-skeletons",
                  "aria-label": isZh ? "正在生成下一步建议…" : "Predicting next steps…",
                  children: [
                    jsx("span", { className: "dsh-cp-skeleton" }),
                    jsx("span", { className: "dsh-cp-skeleton" }),
                    jsx("span", { className: "dsh-cp-skeleton" }),
                    jsx("span", { className: "dsh-cp-skeleton" }),
                  ],
                })
              : null,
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
