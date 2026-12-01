# dsh-composer-predictions · DeepSeek Harness 输入预测插件

**Context-aware next-step prompt suggestions for DeepSeek Harness Desktop & Web. Click to edit, never auto-send.**  
**为 DeepSeek Harness（Desktop / Web）打造的下一步输入预测插件：短标签选方向、悬停看全文、点击仅填草稿且绝不自动发送。**

> Sister plugin to [**Hermes Composer Predictions**](https://github.com/xuhuawork/hermes-composer-predictions) (Official Hermes Catalog) — sharing the same unified `I✦` interaction language and zero-cache-drift architecture.

![DeepSeek Harness Composer Predictions bar above the composer](./docs/screenshots/composer-predictions.png)

> **4 intent chips · Editable draft only (never auto-sends) · 5s overwrite lock · 0B prompt-cache drift · Cold+Hot sessions · Zero external runtime deps**  
> **4 枚意图短标签 · 仅填可编辑草稿（绝不自动发送）· 5 秒防误覆盖锁 · 0B 主会话缓存损耗 · 支持冷/热会话 · 零外部运行时依赖**

---

## Quick Install · 快速安装

```sh
# Dry-run check (touches nothing)
node scripts/install.mjs --profile desktop --dry-run

# Install into DeepSeek Harness Desktop profile (creates automatic timestamped backup)
node scripts/install.mjs --profile desktop

# Uninstall cleanly anytime
node scripts/install.mjs --profile desktop --uninstall
```

> Also works with any custom `dsh` Web profile (`--profile <name>`). Never modifies `DeepSeek Harness.app` or `app.asar`. Restart DeepSeek Harness after install/uninstall to activate.

---

## Features · 核心特性

- **Short intent chips, full-prompt hover preview (`短标签选方向，悬停看全文`)**  
  After each assistant reply settles, up to four untruncated short chips appear cleanly above the composer (`conversation.input.dock`), spanning `ask`, `refine`, `action`, and `verify`. Hover any chip to read the full ready-to-send prompt.
- **Editable draft only + 5s overwrite guard (`仅填草稿不抢发 + 5 秒防误覆盖锁`)**  
  Clicking a chip calls `inputActions.setDraft(...)` and **never calls `submit()`**. When the composer already holds a different unsent draft, the first click intercepts with an inline warning; a second click on the same chip within 5 seconds confirms replacement.
- **0-byte Prompt Cache drift (`0B 主会话历史与缓存损耗`)**  
  The host Cordis service (`ComposerPredictionsService`) reads at most the latest **6 nonempty visible user/assistant messages** (`12,000` char cap) strictly read-only, runs a single stateless `ctx.llm.prepareCall(...)` at the model's fastest reasoning effort, and **never calls `session.append(...)`**. Hidden reasoning/CoT blocks, tool calls, and system/developer prompts are never sent.
- **Automatic language matching & zero-flicker refresh (`语言自动跟随 & 换一组零闪烁`)**  
  Language strictly follows your latest human message (Chinese or English). Clicking **↻ New suggestions / ↻ 换一组** keeps previous chips visible while fetching and swaps cleanly (`60ms` / `80ms`, skipped under `prefers-reduced-motion`). Revisiting an unchanged turn reuses the validated in-memory cache with zero extra LLM calls.
- **One-click pause (`I✦` 随时开关)**  
  Click `I✦` on the left of the strip to pause predictions anytime (persisted in `localStorage`; zero requests while paused).

---

## Architecture · 架构说明

| Layer | File | Responsibility |
|---|---|---|
| Pure Core | [`lib/core.js`](./lib/core.js) | Read-only session extraction (`<=6` msgs, `<=12,000` chars), language detection, prompt builder, JSON parser/clipper, 5s overwrite guard |
| Host Cordis Service | [`lib/index.js`](./lib/index.js) | `TypertRemoteService` (`composerPredictions/generate`), stateless `ctx.llm.prepareCall`, LRU turn cache, abort & disposal cleanup |
| Typert Contracts | [`lib/typert.host.js`](./lib/typert.host.js), [`lib/typert.remote-client.js`](./lib/typert.remote-client.js) | Strict Zod RPC schemas auto-discovered by `@deepseek-ai/dsh-typert-loader` |
| Browser Client UI | [`lib/client.js`](./lib/client.js) | `window.__ModuleLoader__.load` bundle mounted into `conversation.input.dock` (`order: 30`) using native DeepSeek Harness CSS design tokens |
| Bundle Patch | [`cordis.patch.yml`](./cordis.patch.yml) | Declarative Cordis bundle mount (`maxMessages`, `maxInputChars`, `maxOutputTokens`, `timeoutMs`) |

---

## Local Verification · 本地测试与校验

```sh
npm run check
```

## License

MIT.
