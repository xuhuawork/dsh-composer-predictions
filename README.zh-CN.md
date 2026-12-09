# dsh-composer-predictions（DeepSeek Harness 输入预测插件）

> **源自沈序桦（Shen Xuhua）研发并合入 Hermes 官方插件目录的 [Hermes Composer Predictions](https://github.com/xuhuawork/hermes-composer-predictions) 提示词预测架构，面向 DeepSeek Harness（Desktop / Web）底层双端重构的原生二次开发版本。**
>
> 完整延续同一套 `I✦` 视觉符号体系、四维意图提示词工程（追问 / 精修 / 执行 / 验证）与 `0B` 主会话缓存零损耗旁路范式：每轮回复落定后即刻直出最多 4 张 1–2 行完整可执行提示词卡片，点击仅写入可编辑草稿，绝不自动抢发。

[![GitHub Stars](https://img.shields.io/github/stars/xuhuawork/dsh-composer-predictions?style=social)](https://github.com/xuhuawork/dsh-composer-predictions) [![Awesome DSH Plugin 已收录](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com/zh/p/xuhuawork/dsh-composer-predictions/) [![dsh.so risk](https://cdn.dsh.so/badge/dsh-composer-predictions-xuhuawork.svg)](https://www.dsh.so/zh/artifact/dsh-composer-predictions-xuhuawork/?ref=badge) [![DSH Hub 已验证](https://img.shields.io/badge/DSH%20Hub-Verified%20已验证-16a34a)](https://dsh-hub.cc/plugins/xuhuawork/dsh-composer-predictions) [![Hermes 姐妹插件](https://img.shields.io/badge/Hermes%20Desktop-官方目录-16a34a)](https://github.com/xuhuawork/hermes-composer-predictions) [![OpenClaw 姐妹插件](https://img.shields.io/badge/OpenClaw-原生姐妹插件-e14b3c)](https://github.com/xuhuawork/openclaw-composer-predictions) [![反馈与建议](https://img.shields.io/badge/反馈与建议-GitHub%20Issues-4d6bfe)](https://github.com/xuhuawork/dsh-composer-predictions/issues)

![DeepSeek Harness Composer Predictions 实机功能动态演示（流光加载 → 预览全文 → 点击填草稿 → 5 秒防误覆盖 → 换一组）](./docs/demo/composer-predictions.gif)

<details>
<summary>查看亮色 / 暗色静态高清截图</summary>

![DeepSeek Harness Composer Predictions 亮色界面效果（中文）](./docs/screenshots/composer-predictions-light.png)
![DeepSeek Harness Composer Predictions 暗色界面效果（English）](./docs/screenshots/composer-predictions.png)

</details>

## 三端姐妹插件矩阵

| 平台 | 仓库 | 当前版本 | 收录与适配状态 |
| :--- | :--- | :--- | :--- |
| **Hermes Desktop** | [`xuhuawork/hermes-composer-predictions`](https://github.com/xuhuawork/hermes-composer-predictions) | `v0.3.1` | Hermes 官方插件目录 · Awesome Hermes（EN & ZH） |
| **DeepSeek Harness (DSH)**（本仓） | [`xuhuawork/dsh-composer-predictions`](https://github.com/xuhuawork/dsh-composer-predictions) | `v0.2.4` | Awesome DSH Plugin · DSH Hub 已验证 · dsh.so 低风险 |
| **OpenClaw（`2026.12.1`）** | [`xuhuawork/openclaw-composer-predictions`](https://github.com/xuhuawork/openclaw-composer-predictions) | `v0.1.4` | 原生 Control UI 替换插件 · 本地已验收通过 |

## v0.2.4 键盘更新

![DSH 键盘演示：双 Tab 进入卡片、方向键选卡、Enter 只填草稿](./docs/demo/composer-predictions.gif)

*在真实 DSH Web 界面录制的键盘开发预览，使用示例建议。*

单按 `Tab` 不抢原生焦点；快速双按且焦点仍在同一空输入区时进入卡片。方向键只选卡，`Enter` 只填草稿，`Esc` 回输入框。手动编辑会重置覆盖确认。

## v0.2.3 原有功能

- **直出两行完整提示词卡片（所见即所得）：** 卡片直接展示 1–2 行完整可执行提示词（中文约 15–42 字 / 英文 8–22 词），一眼看清全文即可点选填入草稿，不再依赖短标签猜词；超两行或键盘导航时自动显示完整气泡。
- **解析器升级：** 原生支持 `prompt`-only 响应结构，修复同前缀不同完整建议被误去重的问题。

## 快速安装

```sh
git clone https://github.com/xuhuawork/dsh-composer-predictions.git
cd dsh-composer-predictions

# 可选：预演检查（不改动任何文件）
node scripts/install.mjs --profile desktop --dry-run

# 安装到 DeepSeek Harness Desktop（自动备份原 package.json）
node scripts/install.mjs --profile desktop

# 随时干净卸载
node scripts/install.mjs --profile desktop --uninstall
```

> 同样支持任意 `dsh` 自定义 Web Profile（`--profile <name>`）。全程不修改 `DeepSeek Harness.app` 或 `app.asar`，安装或卸载后重启 DeepSeek Harness 即可生效。

## 核心工程保证

- **零自动发送**：仅通过 `inputActions.setDraft(...)` 写入可编辑草稿，绝不调用 `submit()`。
- **5 秒防误覆盖锁**：输入框已有不同未发草稿时，首次点击拦截提示，5 秒内再点同一张卡片才执行替换。
- **0B 主会话缓存损耗**：服务端只读提取最近最多 **6 条非空可见问答**（上限 `12,000` 字符），经宿主 `ctx.llm.prepareCall` 发起单次无状态请求（优先最低推理强度以缩短延迟），绝不调用 `session.append(...)`，不发送思考链（reasoning）、工具调用与系统提示词。
- **语言自动跟随 & 换一组零闪烁**：自动跟随你最近一条中文/英文消息，点击「↻ 换一组」平滑替换且自动避开已展示建议；回到未变动旧会话直接复用缓存，零重复调用。
- **纯键盘快捷键（对齐 Hermes 交互）**：
  - **键盘选卡**：单按 `Tab` 保留原生焦点顺序；仅当焦点仍在同一个空输入区内，快速双按 `Tab` 才进入卡片。方向键选卡，`Enter` 只写可编辑草稿，`Esc` 回输入框。`Shift+Tab`、输入法、`/`、`@`、附件和引用优先交给宿主。
  - **直达快捷键**：`Option + 1~4`（Windows/Linux 为 `Alt + 1~4`）焦点在输入区或卡片上时填入对应建议（受 5 秒防误覆盖锁保护），`Option + R` / `Alt + R` 一键换一组。
- **独立轻量小模型路由**：主对话开着较慢/较贵的旗舰模型时，可在插件配置或 `cordis.patch.yml` 中单独指定 `provider` 与 `model`（例如 `deepseek-account` / `deepseek-flash`）专跑旁路预测，省钱又秒出。
- **无框原生 UI 与 60fps 丝滑微动效**：自动适配 DeepSeek Harness 亮/暗双主题，冷加载采用等高流光骨架零跳动过渡；点击左侧无框 `I✦` 开关随时暂停（零请求），再次点开立即级联恢复本轮已生成建议。

## 本地验证

```sh
npm run check
```

---

## 社区与致谢

- 感谢 [LINUX DO](https://linux.do) 开发者社区的开源交流、试用与改进反馈。

⭐ 如果 **dsh-composer-predictions** 帮你留住了 DeepSeek Harness 的连贯心流，欢迎在 [GitHub](https://github.com/xuhuawork/dsh-composer-predictions) 点一颗 Star 支持！

## 许可证

MIT。
