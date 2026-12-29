# Compatibility · 0.3.0 / 兼容性

**Web:** tested on DeepSeek Harness 0.4.0-rc.1 with headless Chromium, a local scripted provider and synthetic conversations. Use a recent Chromium with native popovers, CSS anchor positioning and `max-height: stretch`. The settings panel scrolls internally when space above the composer is limited.

**Desktop:** shares the Web client. The final build was not exercised in Desktop. Other host versions, live accounts, real models and physical input methods were not verified. Peer ranges describe dependency requirements, not a tested version matrix.

**网页端：** 在 DeepSeek Harness 0.4.0-rc.1、无界面 Chromium、脚本模型与合成会话上验证。需要支持原生浮层、CSS 锚点定位及 `max-height: stretch` 的新版 Chromium。上方空间不足时设置面板内部滚动。

**桌面端：** 共用网页客户端，本版未在桌面端实测。其他宿主版本、真实账号、线上模型和实体输入法未验证。依赖范围不代表逐版测试通过。

## Host contract / 宿主契约

- Cordis loads `cordis.patch.yml`. Typert exposes `composerPredictions/generate(request, signal)`. The Web ModuleLoader registers `conversation.input.dock` before the input bar.
- `useInput` supplies the draft and revision. `captureInsertion()` checks the live revision, not the text. `setDraft` synchronously replaces the document, strips reference placeholders, splits at LF and moves the caret to the end. This is not an atomic compare-and-set or a separate undo step. The dock refuses ambiguous editors and unsupported input states.
- 宿主通过 `useInput` 提供草稿快照，`captureInsertion()` 复核版本，`setDraft` 同步整篇替换、清除引用占位符、按换行分段并将光标移到末尾。写入不是原子比较交换，也不是独立的撤销步骤。无法唯一定位编辑器或输入状态不安全时停止写入。
