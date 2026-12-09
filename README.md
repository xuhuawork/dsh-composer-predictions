# dsh-composer-predictions · DeepSeek Harness 输入预测插件

**Architected from Shen Xuhua's official [Hermes Composer Predictions](https://github.com/xuhuawork/hermes-composer-predictions) prompt-prediction engine — natively re-engineered for DeepSeek Harness Desktop & Web.**  
**源自沈序桦（Shen Xuhua）研发并合入 Hermes 官方目录的 [Hermes Composer Predictions](https://github.com/xuhuawork/hermes-composer-predictions) 提示词预测架构，面向 DeepSeek Harness 双端微内核深度重构的原生二次开发插件。**

[**Awesome DSH Page**](https://awesome-dsh-plugin.com/p/xuhuawork/dsh-composer-predictions/) · [**v0.2.4 Release**](https://github.com/xuhuawork/dsh-composer-predictions/releases/tag/v0.2.4) · [**⭐ Star on GitHub**](https://github.com/xuhuawork/dsh-composer-predictions) · [**English ↓**](#english) · [**简体中文 ↓**](#简体中文)

[![GitHub Stars](https://img.shields.io/github/stars/xuhuawork/dsh-composer-predictions?style=social)](https://github.com/xuhuawork/dsh-composer-predictions) [![Listed in Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com/p/xuhuawork/dsh-composer-predictions/) [![dsh.so risk](https://cdn.dsh.so/badge/dsh-composer-predictions-xuhuawork.svg)](https://www.dsh.so/artifact/dsh-composer-predictions-xuhuawork/?ref=badge) [![DSH Hub Verified](https://img.shields.io/badge/DSH%20Hub-Verified-16a34a)](https://dsh-hub.cc/plugins/xuhuawork/dsh-composer-predictions) [![Hermes Sister Plugin](https://img.shields.io/badge/Hermes%20Desktop-Official%20Catalog-16a34a)](https://github.com/xuhuawork/hermes-composer-predictions) [![OpenClaw Sister Plugin](https://img.shields.io/badge/OpenClaw-Sister%20Plugin-e14b3c)](https://github.com/xuhuawork/openclaw-composer-predictions) [![Feedback & Issues](https://img.shields.io/badge/Feedback-GitHub%20Issues-4d6bfe)](https://github.com/xuhuawork/dsh-composer-predictions/issues)

![DeepSeek Harness Composer Predictions interactive demo (native Tab → card focus → arrows → editable draft, never auto-sent)](./docs/demo/composer-predictions.gif)

*Keyboard development preview recorded in DSH Web with sample suggestions. The release focuses on keyboard interaction and draft safety.*

> **Direct 2-line full-prompt cards · Frameless native 60fps motion · Editable draft only (never auto-sends) · 5s overwrite lock · 0B prompt-cache drift · Cold+Hot sessions · Zero external runtime deps · 16/16 tests**
>
> **直出两行完整提示词卡片 · 无框原生 60fps 流畅动效 · 仅填可编辑草稿（绝不自动发送）· 5 秒防误覆盖锁 · 0B 主会话缓存损耗 · 支持冷/热会话 · 零外部运行时依赖 · 16/16 测试通过**

<details>
<summary>Static Dark & Light theme screenshots · 暗色 / 亮色静态高清预览</summary>

![DeepSeek Harness Composer Predictions bar above the composer (Dark)](./docs/screenshots/composer-predictions.png)
![DeepSeek Harness Composer Predictions bar above the composer (Light / 中文)](./docs/screenshots/composer-predictions-light.png)

</details>

### Composer Predictions Sister Suite · 三端姐妹插件矩阵

| Platform · 平台 | Repository · 仓库 | Version | Status · 收录与适配状态 |
| :--- | :--- | :--- | :--- |
| **Hermes Desktop** | [`xuhuawork/hermes-composer-predictions`](https://github.com/xuhuawork/hermes-composer-predictions) | `v0.3.1` | Official Hermes Plugin Catalog · Awesome Hermes (EN & ZH) |
| **DeepSeek Harness (DSH)** *(this repo)* | [`xuhuawork/dsh-composer-predictions`](https://github.com/xuhuawork/dsh-composer-predictions) | `v0.2.4` | Awesome DSH Plugin · DSH Hub Verified · dsh.so Low Risk |
| **OpenClaw (`2026.12.1`)** | [`xuhuawork/openclaw-composer-predictions`](https://github.com/xuhuawork/openclaw-composer-predictions) | `v0.1.4` | Native Control UI Replacement · Verified Local Package |

---

<a id="english"></a>

## English

### What's new in v0.2.4

- Single `Tab` keeps normal DSH focus order. A quick double `Tab` enters the cards only if focus stayed inside the same empty composer.
- Arrow keys select; `Enter` fills an editable draft and never sends; `Esc` goes back to the composer.
- Editing a draft resets any pending overwrite confirmation. Input methods, menus, attachments, and references keep priority.

### What changed in v0.2.3

- **Direct 2-line full-prompt cards (WYSIWYG):** Replaces truncated short labels with up to 4 complete, ready-to-send 1–2 line prompt cards (`15–42` Chinese characters or `8–22` English words) directly above the composer (`conversation.input.dock`). Scan full prompts at a glance without hover guesswork; overflow tooltips remain available whenever text exceeds 2 lines or via keyboard navigation.
- **Prompt-only schema & prefix-dedupe fix:** Updated `lib/core.js` parser to support prompt-only WYSIWYG cards cleanly without dropping distinct prompts that share an opening phrase.

### Quick Install

```sh
git clone https://github.com/xuhuawork/dsh-composer-predictions.git
cd dsh-composer-predictions

# Optional dry-run check (touches nothing)
node scripts/install.mjs --profile desktop --dry-run

# Install into DeepSeek Harness Desktop profile (creates automatic timestamped backup)
node scripts/install.mjs --profile desktop

# Uninstall cleanly anytime
node scripts/install.mjs --profile desktop --uninstall
```

> Also works with any custom `dsh` Web profile (`--profile <name>`). Never modifies `DeepSeek Harness.app` or `app.asar`. Restart DeepSeek Harness after install/uninstall to activate.

### Core Features

- **Direct full-prompt cards (`ask` / `refine` / `action` / `verify`)**  
  After each assistant reply settles, up to four grounded 1–2 line prompt cards appear cleanly above the composer (`conversation.input.dock`).
- **Editable draft only + 5s overwrite guard**  
  Clicking a card calls `inputActions.setDraft(...)` and **never calls `submit()`**. When the composer already holds a different unsent draft, the first click intercepts with an inline warning; a second click on the same card within 5 seconds confirms replacement.
- **0-byte Prompt Cache drift**  
  The host Cordis service (`ComposerPredictionsService`) reads at most the latest **6 nonempty visible user/assistant messages** (`12,000` char cap) strictly read-only, runs a single stateless `ctx.llm.prepareCall(...)` at the model's fastest reasoning effort, and **never calls `session.append(...)`**. Hidden reasoning/CoT blocks, tool calls, and system/developer prompts are never sent.
- **Automatic language matching & zero-flicker refresh**  
  Language strictly follows your latest human message (Chinese or English). Clicking **↻ New suggestions / ↻ 换一组** keeps previous cards visible while fetching and swaps cleanly (`60ms` / `80ms`, skipped under `prefers-reduced-motion`). Revisiting an unchanged turn reuses the validated in-memory cache with zero extra LLM calls.
- **Keyboard shortcuts (Hermes-aligned)**  
  - **Keyboard**: A single `Tab` follows normal focus order. Two quick Tabs enter the cards only if focus stayed inside the same empty composer. Arrow keys select a card, `Enter` fills the editable draft without sending, and `Esc` returns to the editor. Host menus, IME, and rich drafts take precedence.
  - **Direct jump (`Option/Alt + 1..4` & `Option/Alt + R`)**: when the composer editor or a suggestion card has focus, insert a suggestion (with the five-second overwrite guard) or refresh.
- **Dedicated fast-model routing**  
  When your main conversation uses a slower flagship model, optionally pin a fast sidecar route in your profile `cordis.patch.yml` (or DSH plugin config):
  ```yaml
  - id: composer-predictions
    config:
      provider: deepseek-account
      model: deepseek-flash
  ```
- **One-click pause & instant cached resume (`I✦`)**  
  Click the frameless `I✦` toggle on the left to pause predictions anytime (persisted in `localStorage`; zero requests while paused) and click again to cascade already-generated cards back immediately with zero extra LLM call.

### Architecture

| Layer | File | Responsibility |
|---|---|---|
| Pure Core | [`lib/core.js`](./lib/core.js) | Read-only session extraction (`<=6` msgs, `<=12,000` chars), language detection, prompt builder, JSON parser, 5s overwrite guard |
| Host Cordis Service | [`lib/index.js`](./lib/index.js) | `TypertRemoteService` (`composerPredictions/generate`), stateless `ctx.llm.prepareCall`, LRU turn cache, abort & disposal cleanup |
| Typert Contracts | [`lib/typert.host.js`](./lib/typert.host.js), [`lib/typert.remote-client.js`](./lib/typert.remote-client.js) | Strict Zod RPC schemas auto-discovered by `@deepseek-ai/dsh-typert-loader` |
| Browser Client UI | [`lib/client.js`](./lib/client.js) | `window.__ModuleLoader__.load` bundle mounted into `conversation.input.dock` (`order: 30`) using native DeepSeek Harness CSS design tokens |
| Bundle Patch | [`cordis.patch.yml`](./cordis.patch.yml) | Declarative Cordis bundle mount (`maxMessages`, `maxInputChars`, `maxOutputTokens`, `timeoutMs`) |

---

<a id="简体中文"></a>

## 简体中文

### v0.2.4 键盘更新

单按 `Tab` 不抢焦点；快速双按且焦点仍在同一空输入区时进入卡片。方向键只选卡，`Enter` 只填草稿，`Esc` 回输入框。手动编辑草稿会重置覆盖确认。

### v0.2.3 原有功能

- **所见即所得，直出两行完整提示词卡片：** 将原有短标签全面升级为最多 4 张 1–2 行完整可执行提示词卡片（中文约 15–42 字 / 英文 8–22 词），直接在输入框上方（`conversation.input.dock`）扫一眼即可拍板，无需悬停猜词；超出两行或键盘导航时仍保留完整气泡预览。
- **解析与去重升级：** 优化 `lib/core.js` 解析逻辑，原生支持 `prompt`-only 所见即所得卡片，并修复相同前缀的不同完整建议被误去重的问题。

### 核心特性

- **仅填草稿不抢发 + 5 秒防误覆盖锁：** 仅通过 `inputActions.setDraft(...)` 写入可编辑草稿，绝不调用 `submit()`；输入框已有不同未发内容时，首次点击拦截提示，5 秒内再点同一建议才替换。
- **0B 主会话缓存损耗：** 服务端只读提取最近最多 **6 条非空可见问答**（上限 `12,000` 字符），经 `ctx.llm.prepareCall` 发起单次无状态推理（优先最低推理强度），绝不调用 `session.append(...)`，不发送思考链、工具调用与系统提示词。
- **语言自动跟随 & 换一组零闪烁：** 严格跟随最近一条人类自然语言消息；点击「↻ 换一组」保留旧卡片平滑过渡（`60ms` / `80ms`），回到未变动旧会话直接复用缓存。
- **纯键盘快捷键：** 单 `Tab` 保留原生焦点，安全时双 `Tab` 进入卡片；方向键选卡，`Enter` 填草稿，`Esc` 回输入框。
- **独立轻量小模型路由：** 可在 `cordis.patch.yml` 中单独配置 `deepseek-flash` 等快模型专跑旁路预测，省钱又秒出。
- **无框原生 `I✦` 开关：** 随时一键暂停（零请求），再次点开立即恢复本轮缓存建议。独立中文说明另见 [README.zh-CN.md](./README.zh-CN.md)。

---

## Local Verification · 本地测试与校验

```sh
npm run check
```

> 16/16 automated unit & sandbox installer tests passing.

---

## Community & Acknowledgments · 社区与致谢

- Thanks to the [LINUX DO](https://linux.do) developer community for open-source discussion, testing, and feedback.
- 感谢 [LINUX DO](https://linux.do) 开发者社区的开源交流、试用与改进反馈。

⭐ If **dsh-composer-predictions** keeps your DeepSeek Harness workflow unbroken, a star on [GitHub](https://github.com/xuhuawork/dsh-composer-predictions) is warmly appreciated!  
⭐ 如果这个小插件帮你留住了 DeepSeek Harness 的连贯心流，欢迎在 [GitHub](https://github.com/xuhuawork/dsh-composer-predictions) 点一颗 Star 支持！

## License · 许可证

MIT.
