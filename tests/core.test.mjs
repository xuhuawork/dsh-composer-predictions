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

test("resolveShortcutAction maps Alt/Option+1..4 and Alt/Option+R cleanly without interfering with other modifiers", () => {
  assert.deepEqual(resolveShortcutAction({ altKey: true, code: "Digit1" }, 4), { type: "select", index: 0 });
  assert.deepEqual(resolveShortcutAction({ altKey: true, code: "Digit4" }, 4), { type: "select", index: 3 });
  assert.equal(resolveShortcutAction({ altKey: true, code: "Digit4" }, 2), null);
  assert.deepEqual(resolveShortcutAction({ altKey: true, code: "KeyR" }, 2), { type: "refresh" });
  assert.equal(resolveShortcutAction({ altKey: true, metaKey: true, code: "Digit1" }, 4), null);
  assert.equal(resolveShortcutAction({ altKey: false, code: "Digit1" }, 4), null);
});

test("resolveShortcutAction supports Hermes-aligned Tab / ArrowLeft / ArrowRight / Escape on empty composer only", () => {
  const emptyNav = { draftEmpty: true, inComposerOrStrip: true, menuOpen: false, selectedIdx: -1 };
  // Tab cycles forward 0 -> 1 -> 2 -> 3 -> 0
  assert.deepEqual(resolveShortcutAction({ key: "Tab", code: "Tab" }, 4, emptyNav), { type: "highlight", index: 0 });
  assert.deepEqual(resolveShortcutAction({ key: "Tab", code: "Tab" }, 4, { ...emptyNav, selectedIdx: 0 }), { type: "highlight", index: 1 });
  assert.deepEqual(resolveShortcutAction({ key: "Tab", code: "Tab" }, 4, { ...emptyNav, selectedIdx: 3 }), { type: "highlight", index: 0 });

  // ArrowLeft cycles backward -1 -> 3 -> 2 -> 0 -> 3
  assert.deepEqual(resolveShortcutAction({ key: "ArrowLeft", code: "ArrowLeft" }, 4, emptyNav), { type: "highlight", index: 3 });
  assert.deepEqual(resolveShortcutAction({ key: "ArrowLeft", code: "ArrowLeft" }, 4, { ...emptyNav, selectedIdx: 2 }), { type: "highlight", index: 1 });
  assert.deepEqual(resolveShortcutAction({ key: "ArrowLeft", code: "ArrowLeft" }, 4, { ...emptyNav, selectedIdx: 0 }), { type: "highlight", index: 3 });

  // ArrowRight accepts active chip (or chip 0 if none highlighted yet)
  assert.deepEqual(resolveShortcutAction({ key: "ArrowRight", code: "ArrowRight" }, 4, emptyNav), { type: "accept", index: 0 });
  assert.deepEqual(resolveShortcutAction({ key: "ArrowRight", code: "ArrowRight" }, 4, { ...emptyNav, selectedIdx: 2 }), { type: "accept", index: 2 });

  // Escape dismisses active highlight only
  assert.equal(resolveShortcutAction({ key: "Escape", code: "Escape" }, 4, emptyNav), null);
  assert.deepEqual(resolveShortcutAction({ key: "Escape", code: "Escape" }, 4, { ...emptyNav, selectedIdx: 1 }), { type: "dismiss" });

  // Safety guards: never intercept Shift+Tab, non-empty draft, IME composing, unfocused composer, or open slash/mention menu
  assert.equal(resolveShortcutAction({ key: "Tab", code: "Tab", shiftKey: true }, 4, emptyNav), null);
  assert.equal(resolveShortcutAction({ key: "ArrowRight", code: "ArrowRight" }, 4, { ...emptyNav, draftEmpty: false }), null);
  assert.equal(resolveShortcutAction({ key: "Tab", code: "Tab", isComposing: true }, 4, emptyNav), null);
  assert.equal(resolveShortcutAction({ key: "Tab", code: "Tab" }, 4, { ...emptyNav, menuOpen: true }), null);
  assert.equal(resolveShortcutAction({ key: "Tab", code: "Tab" }, 4, { ...emptyNav, inComposerOrStrip: false }), null);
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
