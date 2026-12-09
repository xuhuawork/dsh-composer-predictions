import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import {
  clipLabel,
  detectLanguageFromText,
  extractRecentConversation,
  buildPredictionPrompt,
  parsePredictionResponse,
  evaluateDraftClick,
  resolveShortcutAction,
  buildCandidateRoutes,
} from "../lib/core.js";

function makeFakeSession(events) {
  let appendCalled = 0;
  return {
    id: "sess-test-1",
    get seq() {
      return events.length;
    },
    eventAt(i) {
      return events[i];
    },
    append() {
      appendCalled += 1;
      throw new Error("Mutation forbidden: session.append must never be called");
    },
    get appendCount() {
      return appendCalled;
    },
  };
}

test("clipLabel clips CJK at 18 code points and Latin at 48 without splitting surrogate pairs", () => {
  assert.equal(clipLabel("排查超时边界条件"), "排查超时边界条件");
  const longZh = "一二三四五六七八九十一二三四五六七八九十";
  const clippedZh = clipLabel(longZh);
  assert.equal(Array.from(clippedZh).length, 18);
  assert.ok(clippedZh.endsWith("…"));

  const longEn = "Inspect every single retry timeout edge case across concurrent workers in production";
  const clippedEn = clipLabel(longEn);
  assert.equal(Array.from(clippedEn).length, 48);
  assert.ok(clippedEn.endsWith("…"));
});

test("detectLanguageFromText strictly prefers Chinese when Han characters exist", () => {
  assert.equal(detectLanguageFromText("帮我重构一下 retry queue"), "zh");
  assert.equal(detectLanguageFromText("Refactor the retry queue with exponential backoff"), "en");
  assert.equal(detectLanguageFromText("   ", "zh"), "zh");
});

test("extractRecentConversation is strictly read-only, filters hidden blocks, and caps at 6 msgs / 12000 chars", () => {
  const events = [
    { seq: 0, type: "system/message", data: { content: [{ type: "text", text: "SECRET SYSTEM PROMPT" }] } },
    { seq: 1, type: "model/selection", data: { provider: "deepseek-account", model: "deepseek-flash" } },
    { seq: 2, type: "user/message", data: { source: { kind: "internal" }, content: [{ type: "text", text: "hidden internal prompt" }] } },
    { seq: 3, type: "user/message", data: { source: { kind: "user" }, content: [{ type: "text", text: "第一轮中文提问" }] } },
    {
      seq: 4,
      type: "assistant/message",
      data: {
        message: {
          content: [
            { type: "reasoning", text: "SECRET CHAIN OF THOUGHT" },
            { type: "tool-call", name: "bash", input: { cmd: "ls" } },
            { type: "text", text: "English assistant reply #1" },
          ],
        },
      },
    },
  ];
  // Add 8 more visible messages so total visible > 6
  for (let i = 0; i < 4; i += 1) {
    events.push({
      seq: events.length,
      type: "user/message",
      data: { source: { kind: "user" }, content: [{ type: "text", text: `第 ${i + 2} 轮用户中文消息` }] },
    });
    events.push({
      seq: events.length,
      type: "assistant/message",
      data: { message: { content: [{ type: "text", text: `English reply #${i + 2} ${"x".repeat(2500)}` }] } },
    });
  }

  const session = makeFakeSession(events);
  const extracted = extractRecentConversation(session);

  assert.equal(session.appendCount, 0);
  assert.equal(extracted.eligible, true);
  assert.equal(extracted.messages.length, 6);
  // Language stays Chinese from latest human turn even though assistant replied in English
  assert.equal(extracted.language, "zh");
  assert.deepEqual(extracted.route, { provider: "deepseek-account", model: "deepseek-flash" });

  const totalChars = extracted.messages.reduce((sum, m) => sum + m.text.length, 0);
  assert.ok(totalChars <= 12000, `expected <= 12000 chars, got ${totalChars}`);

  const serialized = JSON.stringify(extracted.messages);
  assert.ok(!serialized.includes("SECRET SYSTEM PROMPT"));
  assert.ok(!serialized.includes("SECRET CHAIN OF THOUGHT"));
  assert.ok(!serialized.includes("hidden internal prompt"));
});

test("extractRecentConversation marks session ineligible when last visible message is from user", () => {
  const session = makeFakeSession([
    { seq: 0, type: "user/message", data: { source: { kind: "user" }, content: [{ type: "text", text: "Hello" }] } },
  ]);
  const extracted = extractRecentConversation(session);
  assert.equal(extracted.eligible, false);
});

test("extractRecentConversation keeps Chinese language when latest user message is punctuation like '?'", () => {
  const session = makeFakeSession([
    { seq: 0, type: "user/message", data: { source: { kind: "user" }, content: [{ type: "text", text: "安装 DeepSeek market." }] } },
    { seq: 1, type: "assistant/message", data: { message: { content: [{ type: "text", text: "好的，已完成安装。" }] } } },
    { seq: 2, type: "user/message", data: { source: { kind: "user" }, content: [{ type: "text", text: "?" }] } },
    { seq: 3, type: "assistant/message", data: { message: { content: [{ type: "text", text: "是的，这就是 DSH 官方插件市场。" }] } } },
  ]);
  const extracted = extractRecentConversation(session);
  assert.equal(extracted.eligible, true);
  assert.equal(extracted.language, "zh");
});

test("buildPredictionPrompt embeds avoid_repeating_labels when refreshing", () => {
  const { system, userInput } = buildPredictionPrompt(
    [
      { role: "user", text: "帮我检查一下重试逻辑" },
      { role: "assistant", text: "已完成检查，所有 104 项测试通过。" },
    ],
    "zh",
    ["排查超时边界", "评估回滚风险"]
  );
  assert.ok(system.includes("Simplified Chinese"));
  assert.ok(userInput.includes("avoid_repeating_labels"));
  assert.ok(userInput.includes("排查超时边界"));
});

test("parsePredictionResponse handles fenced JSON, trailing commas, deduplication, and 4-item cap", () => {
  const raw = `Here you go:\n\`\`\`json
  {
    "suggestions": [
      {"intent": "verify", "label": "排查超时边界", "prompt": "逐项排查超时边界条件，确认并发重试不会竞争。"},
      {"intent": "verify", "label": "排查超时边界", "prompt": "重复标签应被去重"},
      {"intent": "ask", "label": "评估回滚风险", "prompt": "对比新旧队列的回滚成本，列出上线前必须确认的兼容项。"},
      {"intent": "refine", "label": "精简错误日志", "prompt": "收紧重试失败时的错误日志格式，只保留关键上下文。"},
      {"intent": "action", "label": "补跑压测验证", "prompt": "写一个高并发压测脚本验证指数退避策略。"},
      {"intent": "unknown", "label": "第五条应截断", "prompt": "超出四条限制。"},
    ]
  }
  \`\`\``;

  const parsed = parsePredictionResponse(raw);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].intent, "verify");
  assert.equal(parsed[0].label, "排查超时边界");
  assert.equal(parsed[1].label, "评估回滚风险");
  assert.equal(parsed[3].label, "补跑压测验证");
});

test("parsePredictionResponse supports prompt-only WYSIWYG items without false prefix dedupe", () => {
  const raw = JSON.stringify({
    suggestions: [
      {
        intent: "verify",
        prompt: "先帮我检查一下重试逻辑在超时场景下有没有并发竞争问题",
      },
      {
        intent: "action",
        prompt: "先帮我检查一下重试逻辑在超时场景下的日志脱敏是否完整",
      },
      {
        intent: "ask",
        text: "对比一下新旧队列回滚时的兼容性风险",
      },
    ],
  });

  const parsed = parsePredictionResponse(raw);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].prompt, "先帮我检查一下重试逻辑在超时场景下有没有并发竞争问题");
  assert.equal(parsed[1].prompt, "先帮我检查一下重试逻辑在超时场景下的日志脱敏是否完整");
  assert.equal(parsed[2].prompt, "对比一下新旧队列回滚时的兼容性风险");
  assert.ok(parsed[0].label.length > 0);
  assert.ok(parsed[1].label.length > 0);
  assert.ok(parsed[2].label.length > 0);
});

test("evaluateDraftClick enforces 5s two-click overwrite guard on different non-empty drafts", () => {
  // Empty draft -> immediate insert
  const r1 = evaluateDraftClick({ currentDraft: "", targetId: 0, targetPrompt: "Run soak test", armed: null, now: 1000 });
  assert.equal(r1.action, "insert");

  // Same draft -> immediate insert
  const r2 = evaluateDraftClick({ currentDraft: "Run soak test", targetId: 0, targetPrompt: "Run soak test", armed: null, now: 1000 });
  assert.equal(r2.action, "insert");

  // Different non-empty draft -> first click arms 5s guard
  const r3 = evaluateDraftClick({ currentDraft: "My half-written thought", targetId: 1, targetPrompt: "Compare rollback risk", armed: null, now: 1000 });
  assert.equal(r3.action, "confirm");
  assert.equal(r3.armed.id, 1);
  assert.equal(r3.armed.expiresAt, 6000);

  // Second click on DIFFERENT chip -> re-arms instead of overwriting
  const r4 = evaluateDraftClick({ currentDraft: "My half-written thought", targetId: 2, targetPrompt: "Tighten logs", armed: r3.armed, now: 3000 });
  assert.equal(r4.action, "confirm");
  assert.equal(r4.armed.id, 2);

  // Second click on SAME chip within 5s -> insert
  const r5 = evaluateDraftClick({ currentDraft: "My half-written thought", targetId: 1, targetPrompt: "Compare rollback risk", armed: r3.armed, now: 5500 });
  assert.equal(r5.action, "insert");

  // Click on SAME chip AFTER 5s expiry -> re-arms
  const r6 = evaluateDraftClick({ currentDraft: "My half-written thought", targetId: 1, targetPrompt: "Compare rollback risk", armed: r3.armed, now: 6500 });
  assert.equal(r6.action, "confirm");
});

const editorNav = { from: "editor", draftEmpty: true, canReturn: true, cardIndex: -1, vertical: -1 };
const cardNav = { ...editorNav, from: "card", cardIndex: 1 };
const key = (value, nav = editorNav, event = {}) => resolveShortcutAction({ key: value, ...event }, 4, nav);

test("single Tab stays native; only a primed second Tab inside the same composer focuses a real card", () => {
  assert.deepEqual(key("Tab"), { type: "prime" });
  assert.equal(key("Tab", { ...editorNav, from: "control" }), null);
  assert.deepEqual(key("Tab", { ...editorNav, from: "control", tabPrimed: true }), { type: "focus", index: 0 });
  assert.equal(key("Tab", { ...editorNav, from: null, tabPrimed: true }), null);
  assert.equal(key("Tab", { ...editorNav, tabPrimed: true, draftEmpty: false }), null);
  assert.equal(key("Tab", { ...editorNav, tabPrimed: true }, { repeat: true }), null);
  assert.equal(key("Tab", { ...editorNav, tabPrimed: true }, { shiftKey: true }), null);
});

test("arrows move focus only; Enter accepts only a focused card and Escape returns to the editor", () => {
  assert.deepEqual(key("ArrowRight"), { type: "focus", index: 0 });
  assert.deepEqual(key("ArrowLeft"), { type: "focus", index: 3 });
  assert.deepEqual(key("ArrowRight", cardNav), { type: "focus", index: 2 });
  assert.deepEqual(key("ArrowUp", { ...cardNav, vertical: 0 }), { type: "focus", index: 0 });
  assert.equal(key("ArrowDown", cardNav), null);
  assert.equal(key("Enter"), null);
  assert.deepEqual(key("Enter", cardNav), { type: "select", index: 1 });
  assert.deepEqual(key("Enter", cardNav, { repeat: true }), { type: "ignore" });
  assert.deepEqual(key("Escape", cardNav), { type: "dismiss" });
  assert.equal(key("Escape", { ...cardNav, canReturn: false }), null);
});

test("editing, IME, modals, and unowned inputs take precedence over prediction keys", () => {
  assert.equal(key("ArrowRight", { ...editorNav, draftEmpty: false }), null);
  assert.equal(key("ArrowRight", editorNav, { isComposing: true }), null);
  assert.equal(key("ArrowRight", editorNav, { keyCode: 229 }), null);
  assert.equal(key("ArrowRight", editorNav, { defaultPrevented: true }), null);
  assert.equal(key("Enter", { ...cardNav, blocked: true }), null);
  assert.equal(key("ArrowRight", { ...editorNav, from: null }), null);
});

test("Option digit and refresh shortcuts are scoped to the active editor or its own cards", () => {
  const option = (code, nav = editorNav) => resolveShortcutAction({ altKey: true, code }, 4, nav);
  assert.deepEqual(option("Digit4"), { type: "select", index: 3 });
  assert.deepEqual(option("KeyR", cardNav), { type: "refresh" });
  assert.equal(option("KeyR", null), null);
  assert.equal(option("KeyR", { ...editorNav, from: "control" }), null);
  assert.equal(option("Digit1", { ...editorNav, blocked: true }), null);
});

test("the tested keyboard resolver matches the one shipped in the self-contained client", () => {
  const client = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");
  const start = client.indexOf("    function resolveShortcutAction(");
  const end = client.indexOf("\n    function ComposerPredictionsBar(", start);
  assert.ok(start >= 0 && end > start);
  assert.equal(client.slice(start, end).replace(/^ {4}/gm, "").trim(), resolveShortcutAction.toString());
});

test("buildCandidateRoutes prioritizes explicit fast-model override, then session route, then host default deduplicated", () => {
  const routes = buildCandidateRoutes({
    configProvider: "deepseek-account",
    configModel: "deepseek-flash",
    sessionRoute: { provider: "custom-slow", model: "opus-5.5" },
    defaultRoute: { provider: "deepseek-account", model: "deepseek-flash" },
  });
  assert.deepEqual(routes, [
    { provider: "deepseek-account", model: "deepseek-flash" },
    { provider: "custom-slow", model: "opus-5.5" },
  ]);
});
