/**
 * Pure, framework-independent core for DeepSeek Harness Composer Predictions.
 *
 * Guarantees:
 * - Strictly read-only over Session events (0 bytes mutated, zero Prompt Cache drift).
 * - Excludes hidden reasoning/thinking, tool calls, system/developer prompts, and drafts.
 * - Caps context at <= 6 visible messages and <= 12,000 text characters.
 * - Matches output language strictly to the latest human user message (never flipped by English replies).
 */

export const DEFAULT_MAX_MESSAGES = 6;
export const DEFAULT_MAX_INPUT_CHARS = 12_000;
export const DEFAULT_MAX_OUTPUT_TOKENS = 512;
export const DEFAULT_TIMEOUT_MS = 30_000;
export const MAX_SUGGESTIONS = 4;
export const LABEL_MAX_CJK_CODEPOINTS = 18;
export const LABEL_MAX_LATIN_CODEPOINTS = 48;
export const OVERWRITE_GUARD_MS = 5_000;

export const ALLOWED_INTENTS = new Set(["ask", "refine", "action", "verify"]);

const HAN_REGEX = /\p{Script=Han}/u;
const LETTER_OR_HAN_REGEX = /\p{Script=Han}|[A-Za-z]/u;

/** Count Unicode code points cleanly (never splits surrogate pairs). */
export function codePointLength(str) {
  let count = 0;
  for (const _ of str) count += 1;
  return count;
}

/** Clip text cleanly by Unicode code points with an ellipsis when exceeding maxLen. */
export function clipLabel(raw, maxCjk = LABEL_MAX_CJK_CODEPOINTS, maxLatin = LABEL_MAX_LATIN_CODEPOINTS) {
  const cleaned = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  const limit = HAN_REGEX.test(cleaned) ? maxCjk : maxLatin;
  const chars = Array.from(cleaned);
  if (chars.length <= limit) return cleaned;
  return chars.slice(0, Math.max(1, limit - 1)).join("").trimEnd() + "…";
}

/** Detect preferred suggestion language strictly from text (zh if Han chars present, else en). */
export function detectLanguageFromText(text, fallback = "en") {
  const s = String(text ?? "").trim();
  if (!s) return fallback === "zh" ? "zh" : "en";
  return HAN_REGEX.test(s) ? "zh" : "en";
}

/** Extract plain visible text blocks (explicitly ignoring reasoning, tool-call, image, etc.). */
export function extractVisibleTextBlocks(content) {
  if (typeof content === "string") return content.trim();
  if (!Array.isArray(content)) return "";
  const parts = [];
  for (const block of content) {
    if (block && typeof block === "object" && block.type === "text" && typeof block.text === "string") {
      const t = block.text.trim();
      if (t) parts.push(t);
    }
  }
  return parts.join("\n").trim();
}

/**
 * Iterate all events in a DeepSeek Harness Session (or plain array for tests) in read-only order.
 */
export function readSessionEvents(sessionOrEvents) {
  if (Array.isArray(sessionOrEvents)) return sessionOrEvents;
  if (!sessionOrEvents || typeof sessionOrEvents !== "object") return [];
  if (typeof sessionOrEvents.seq === "number" && typeof sessionOrEvents.eventAt === "function") {
    const out = [];
    const total = sessionOrEvents.seq;
    for (let i = 0; i < total; i += 1) {
      const ev = sessionOrEvents.eventAt(i);
      if (ev) out.push(ev);
    }
    return out;
  }
  if (typeof sessionOrEvents.ownEvents === "function") {
    return Array.from(sessionOrEvents.ownEvents());
  }
  return [];
}

/**
 * Extract the latest <= maxMessages nonempty visible user/assistant turns within maxInputChars,
 * plus turn signature, detected language (from latest human message), and latest active model route.
 */
export function extractRecentConversation(sessionOrEvents, options = {}) {
  const maxMessages = Number.isInteger(options.maxMessages) && options.maxMessages > 0 ? options.maxMessages : DEFAULT_MAX_MESSAGES;
  const maxInputChars = Number.isInteger(options.maxInputChars) && options.maxInputChars > 0 ? options.maxInputChars : DEFAULT_MAX_INPUT_CHARS;

  const events = readSessionEvents(sessionOrEvents);
  const visible = [];
  let lastRoute = null;
  let lastUserText = "";
  let lastAssistantSeq = -1;
  let lastUserSeq = -1;

  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i];
    if (!ev || typeof ev !== "object") continue;
    const seq = typeof ev.seq === "number" ? ev.seq : i;

    if (ev.type === "model/selection" && ev.data && typeof ev.data.provider === "string" && typeof ev.data.model === "string") {
      lastRoute = { provider: ev.data.provider, model: ev.data.model };
      continue;
    }
    if (ev.type === "request/header" && ev.data?.header) {
      const h = ev.data.header;
      if (typeof h.provider === "string" && typeof h.model === "string") {
        lastRoute = { provider: h.provider, model: h.model };
      } else if (typeof ev.data.provider === "string" && typeof ev.data.model === "string") {
        lastRoute = { provider: ev.data.provider, model: ev.data.model };
      }
      continue;
    }

    if (ev.type === "user/message") {
      // Strictly accept genuine user-authored messages (skip injected system/hidden sources)
      const sourceKind = ev.data?.source?.kind;
      if (sourceKind !== undefined && sourceKind !== "user") continue;
      const text = extractVisibleTextBlocks(ev.data?.content);
      if (!text) continue;
      if (LETTER_OR_HAN_REGEX.test(text)) {
        lastUserText = text;
      }
      lastUserSeq = seq;
      visible.push({ role: "user", text, seq });
      continue;
    }

    if (ev.type === "assistant/message") {
      const content = ev.data?.message?.content ?? ev.data?.content;
      const text = extractVisibleTextBlocks(content);
      if (!text) continue;
      lastAssistantSeq = seq;
      visible.push({ role: "assistant", text, seq });
    }
  }

  // Require at least one visible assistant reply after or alongside a conversation
  const eligible = visible.length > 0 && lastAssistantSeq >= 0 && visible[visible.length - 1].role === "assistant";

  // Keep latest <= maxMessages, then enforce maxInputChars from newest backwards
  const recentSlice = visible.slice(-maxMessages);
  const bounded = [];
  let usedChars = 0;
  for (let i = recentSlice.length - 1; i >= 0; i -= 1) {
    const item = recentSlice[i];
    const remaining = maxInputChars - usedChars;
    if (remaining <= 0) break;
    let text = item.text;
    if (text.length > remaining) {
      // Keep the tail of older messages or head+tail for the newest message
      text = remaining > 120 ? "…" + text.slice(-(remaining - 1)) : text.slice(0, remaining);
    }
    bounded.unshift({ role: item.role, text, seq: item.seq });
    usedChars += text.length;
  }

  const language = detectLanguageFromText(lastUserText, options.fallbackLanguage || "en");
  const lastSeq = bounded.length > 0 ? bounded[bounded.length - 1].seq : -1;
  const turnSignature = `${lastUserSeq}:${lastAssistantSeq}:${lastSeq}:${language}`;

  return {
    eligible,
    messages: bounded,
    language,
    route: lastRoute,
    turnSignature,
    lastUserSeq,
    lastAssistantSeq,
  };
}

/** Build the stateless sidecar system + user prompt for intent-based next-step predictions. */
export function buildPredictionPrompt(messages, language, excludeLabels = []) {
  const isZh = language === "zh";
  const langRule = isZh
    ? "Write ALL prompts in natural Simplified Chinese (keep code identifiers/filenames as-is)."
    : "Write ALL prompts in natural concise English.";
  const promptRule = isZh
    ? 'Each "prompt" must be ONE complete, natural, ready-to-send Simplified Chinese message (15-42 Chinese characters) that fits cleanly in 1-2 short lines without omitting concrete targets.'
    : 'Each "prompt" must be ONE complete, natural, ready-to-send English sentence (8-22 words) that fits cleanly in 1-2 short lines without omitting concrete targets.';

  const system = [
    "You predict high-value follow-up prompts for a user working with an AI coding/research assistant.",
    "Given the recent visible turns of the conversation, return STRICT JSON ONLY (no Markdown fences, no prose) with shape:",
    '{"suggestions":[{"intent":"ask|refine|action|verify","prompt":"one complete, ready-to-send next user message"}]}',
    "Rules:",
    `- Produce 3 to ${MAX_SUGGESTIONS} distinct, concrete next-step directions grounded in the actual files, errors, designs, or decisions just discussed.`,
    "- Write directly in the user's voice (what the user would type next). No bullet prefixes, no surrounding quotes, no meta-commentary, and never output generic filler like 'Continue', 'Tell me more', or 'Sounds good'.",
    `- ${promptRule}`,
    `- ${langRule}`,
    '- "intent" must be one of: "ask" (clarify/compare), "refine" (tighten scope/edge cases), "action" (implement/apply), "verify" (test/audit/benchmark).',
  ].join("\n");

  const payload = {
    language: isZh ? "zh-CN" : "en",
    recent_turns: messages.map((m) => ({ role: m.role, text: m.text })),
    ...(Array.isArray(excludeLabels) && excludeLabels.length > 0
      ? { avoid_repeating_labels: excludeLabels.slice(0, 12) }
      : {}),
  };

  const userInput = `Generate next-step prompt suggestions from this JSON conversation context:\n${JSON.stringify(payload)}`;
  return { system, userInput };
}

/** Extract the first balanced JSON object or array substring from raw LLM text. */
function extractJsonSubstring(rawText) {
  const trimmed = String(rawText ?? "").trim();
  if (!trimmed) return "";
  // Strip optional markdown code fences first
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const startObj = candidate.indexOf("{");
  const startArr = candidate.indexOf("[");
  let start = -1;
  let openCh = "{";
  let closeCh = "}";
  if (startObj !== -1 && (startArr === -1 || startObj < startArr)) {
    start = startObj;
    openCh = "{";
    closeCh = "}";
  } else if (startArr !== -1) {
    start = startArr;
    openCh = "[";
    closeCh = "]";
  }
  if (start === -1) return "";
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < candidate.length; i += 1) {
    const ch = candidate[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === openCh) {
      depth += 1;
    } else if (ch === closeCh) {
      depth -= 1;
      if (depth === 0) return candidate.slice(start, i + 1);
    }
  }
  return candidate.slice(start);
}

/**
 * Parse, validate, deduplicate, and normalize model output into <= 4 clean suggestions.
 */
export function parsePredictionResponse(rawText) {
  const jsonText = extractJsonSubstring(rawText);
  if (!jsonText) return [];
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    // Retry once after stripping trailing commas before } or ]
    try {
      parsed = JSON.parse(jsonText.replace(/,\s*([}\]])/g, "$1"));
    } catch {
      return [];
    }
  }

  const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.suggestions) ? parsed.suggestions : [];
  const results = [];
  const seenLabels = new Set();
  const seenPrompts = new Set();

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rawPrompt = String(item.prompt ?? item.text ?? "").replace(/\r\n/g, "\n").trim();
    const explicitLabel = String(item.label ?? item.title ?? "").trim();
    const prompt = rawPrompt || explicitLabel;
    if (!prompt) continue;
    const label = clipLabel(explicitLabel || prompt);
    if (!label) continue;
    const normPrompt = prompt.toLowerCase();
    const normLabel = label.toLowerCase();
    if (seenPrompts.has(normPrompt)) continue;
    if (explicitLabel && seenLabels.has(normLabel)) continue;
    seenPrompts.add(normPrompt);
    if (explicitLabel) seenLabels.add(normLabel);
    const rawIntent = String(item.intent ?? "action").toLowerCase().trim();
    const intent = ALLOWED_INTENTS.has(rawIntent) ? rawIntent : "action";
    results.push({ intent, label, prompt });
    if (results.length >= MAX_SUGGESTIONS) break;
  }

  return results;
}

/**
 * Pure 5-second two-click overwrite guard evaluator.
 * - Returns { action: "insert" } when composer draft is empty, already matches prompt, or user confirms within guardMs.
 * - Returns { action: "confirm", armed: { id, expiresAt } } on first click over a different non-empty draft.
 */
export function evaluateDraftClick({ currentDraft, targetId, targetPrompt, armed, now = Date.now(), guardMs = OVERWRITE_GUARD_MS }) {
  const draft = String(currentDraft ?? "").trim();
  const next = String(targetPrompt ?? "").trim();
  if (!next) return { action: "noop", armed: null };
  if (!draft || draft === next) {
    return { action: "insert", armed: null };
  }
  if (armed && armed.id === targetId && now <= armed.expiresAt) {
    return { action: "insert", armed: null };
  }
  return {
    action: "confirm",
    armed: { id: targetId, expiresAt: now + guardMs },
  };
}

/**
 * Pure keyboard shortcut resolver for:
 * 1) Alt/Option+1..4 (direct select chip) and Alt/Option+R (refresh) — works regardless of draft state.
 * 2) Empty-composer Hermes-style navigation (when draftEmpty && inComposerOrStrip && !isComposing && !menuOpen):
 *    - Tab (without Shift): cycle forward across chips (0 -> 1 -> ... -> n-1 -> 0)
 *    - ArrowLeft (←): cycle backward across chips (n-1 -> ... -> 0)
 *    - ArrowRight (→): accept active chip (or chip 0 if none highlighted yet) into editable draft
 *    - Escape: dismiss active highlight when cycling
 * Uses KeyboardEvent.code for Alt/Option combos so macOS Option characters (¡™£¢ / ®) work reliably.
 */
export function resolveShortcutAction(event, chipCount, navState = null) {
  if (!event || event.isComposing || event.keyCode === 229) {
    return null;
  }
  const code = String(event.code ?? "");
  const key = String(event.key ?? "");

  // 1) Option/Alt direct shortcuts
  if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
    if (code === "KeyR") {
      return { type: "refresh" };
    }
    const match = /^Digit([1-4])$/.exec(code);
    if (match) {
      const index = Number(match[1]) - 1;
      if (index >= 0 && index < chipCount) {
        return { type: "select", index };
      }
    }
    return null;
  }

  // 2) Hermes-aligned Tab / ← / → / Esc navigation (empty composer only, zero conflict with typing or Shift+Tab)
  if (!navState || chipCount <= 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return null;
  }
  const { draftEmpty = false, inComposerOrStrip = false, menuOpen = false, selectedIdx = -1 } = navState;
  if (!draftEmpty || !inComposerOrStrip || menuOpen) {
    return null;
  }

  if (key === "Tab" || code === "Tab") {
    const next = selectedIdx < 0 ? 0 : (selectedIdx + 1) % chipCount;
    return { type: "highlight", index: next };
  }
  if (key === "ArrowLeft" || code === "ArrowLeft") {
    const prev = selectedIdx < 0 ? chipCount - 1 : (selectedIdx - 1 + chipCount) % chipCount;
    return { type: "highlight", index: prev };
  }
  if (key === "ArrowRight" || code === "ArrowRight") {
    const target = selectedIdx >= 0 && selectedIdx < chipCount ? selectedIdx : 0;
    return { type: "accept", index: target };
  }
  if ((key === "Escape" || code === "Escape") && selectedIdx >= 0) {
    return { type: "dismiss" };
  }
  return null;
}

/**
 * Build ordered, deduplicated LLM route candidates:
 * 1) Explicit plugin fast-model override (config.provider + config.model)
 * 2) Active session route
 * 3) Host agentDefaultModel selection
 */
export function buildCandidateRoutes({ configProvider, configModel, sessionRoute, defaultRoute }) {
  const candidates = [];
  const seen = new Set();
  const push = (r) => {
    if (!r?.provider || !r?.model) return;
    const provider = String(r.provider).trim();
    const model = String(r.model).trim();
    if (!provider || !model) return;
    const key = `${provider}::${model}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ provider, model });
  };
  if (configProvider && configModel) {
    push({ provider: configProvider, model: configModel });
  }
  push(sessionRoute);
  push(defaultRoute);
  return candidates;
}
