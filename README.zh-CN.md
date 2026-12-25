# dsh-composer-predictions（DeepSeek Harness 输入预测插件）

> **源自沈序桦（Shen Xuhua）研发并合入 Hermes 官方插件目录的 [Hermes Composer Predictions](https://github.com/xuhuawork/hermes-composer-predictions) 提示词预测架构，面向 DeepSeek Harness（Desktop / Web）底层双端重构的原生二次开发版本。**
>
> 完整延续同一套 `I✦` 视觉符号体系、四维意图提示词工程（追问 / 精修 / 执行 / 验证）与 `0B` 主会话缓存零损耗旁路范式：每轮回复落定后即刻直出最多 4 张 1–2 行完整可执行提示词卡片，点击仅写入可编辑草稿，绝不自动抢发。

[![GitHub Stars](https://img.shields.io/github/stars/xuhuawork/dsh-composer-predictions?style=social)](https://github.com/xuhuawork/dsh-composer-predictions) [![Awesome DSH Plugin 已收录](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com/zh/p/xuhuawork/dsh-composer-predictions/) [![dsh.so risk](https://cdn.dsh.so/badge/dsh-composer-predictions-xuhuawork.svg)](https://www.dsh.so/zh/artifact/dsh-composer-predictions-xuhuawork/?ref=badge) [![DSH Hub 已验证](https://img.shields.io/badge/DSH%20Hub-Verified%20已验证-16a34a)](https://dsh-hub.cc/plugins/xuhuawork/dsh-composer-predictions) [![Hermes 姐妹插件](https://img.shields.io/badge/Hermes%20Desktop-官方目录-16a34a)](https://github.com/xuhuawork/hermes-composer-predictions) [![OpenClaw 姐妹插件](https://img.shields.io/badge/OpenClaw-原生姐妹插件-e14b3c)](https://github.com/xuhuawork/openclaw-composer-predictions) [![反馈与建议](https://img.shields.io/badge/反馈与建议-GitHub%20Issues-4d6bfe)](https://github.com/xuhuawork/dsh-composer-predictions/issues) [![dshfind](https://dshfind.com/api/badge/xuhuawork/dsh-composer-predictions)](https://dshfind.com/zh/plugins/xuhuawork/dsh-composer-predictions)

![DSH native neutral UI · light/dark · keyboard navigation](./docs/demo/composer-predictions.gif)

DSH 0.2.2-rc.1 Web isolated preview with synthetic suggestions / 同版本 Web 隔离环境，使用虚构建议录制。

<details>
<summary>查看亮色 / 暗色静态高清截图</summary>

![DeepSeek Harness Composer Predictions 亮色界面效果（中文）](./docs/screenshots/composer-predictions-light.png)
![DeepSeek Harness Composer Predictions 暗色界面效果（中文）](./docs/screenshots/composer-predictions.png)

</details>

## 三端姐妹插件矩阵

| 平台 | 仓库 | 当前版本 | 收录与适配状态 |
| :--- | :--- | :--- | :--- |
| **Hermes Desktop** | [`xuhuawork/hermes-composer-predictions`](https://github.com/xuhuawork/hermes-composer-predictions) | `v0.4.0` | Hermes 官方插件目录 · Awesome Hermes（EN & ZH） |
| **DeepSeek Harness (DSH)**（本仓） | [`xuhuawork/dsh-composer-predictions`](https://github.com/xuhuawork/dsh-composer-predictions) | `v0.2.5` | Awesome DSH Plugin · DSH Hub 已验证 · dsh.so 低风险 · dshfind 已收录 |
| **OpenClaw** | [`xuhuawork/openclaw-composer-predictions`](https://github.com/xuhuawork/openclaw-composer-predictions) | [`v0.1.5`](https://github.com/xuhuawork/openclaw-composer-predictions/releases/tag/v0.1.5) | 最新发布版 · 原生 Control UI 替换插件 |

## v0.2.5 更新

- 灰阶 I✦ 图标与控件继承 DSH 原生主题，适配亮色和暗色。
- 270ms 焦点滑行动效，静止后光晕消失，支持快速切换、提示气泡延迟与减少动效模式。
- 用 Tab / Shift+Tab 按原生焦点顺序进入卡片，方向键或 Home / End 只在卡片内选卡。松开 Enter 或点击只填草稿，不发送；Esc 回输入框。手动编辑仍会重置覆盖确认。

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
- **键盘选卡**：Tab / Shift+Tab 保留宿主焦点顺序，方向键或 Home / End 只在卡片内使用；松开 Enter 填草稿，Esc 回输入框。刷新使用界面按钮。
- **柔光滑动高亮**：用方向键换卡或移动鼠标时，同一层中性灰柔光以 270ms 滑到目标卡片，运动中短暂增强、停稳后完全消失；提示浮层稍后出现，避免快速切换时闪烁。I✦、卡片边框和悬浮态跟随 DSH 原生亮/暗主题，开启系统「减少动态效果」后直接切换，不播放滑动。
- **独立轻量小模型路由**：主对话开着较慢/较贵的旗舰模型时，可在插件配置或 `cordis.patch.yml` 中单独指定 `provider` 与 `model`（例如 `deepseek-account` / `deepseek-flash`）专跑旁路预测，省钱又秒出。
- **无框原生 UI 与 细腻的原生微动效**：自动适配 DeepSeek Harness 亮/暗双主题，冷加载采用等高流光骨架零跳动过渡；点击左侧无框 `I✦` 开关随时暂停（零请求），再次点开立即级联恢复本轮已生成建议。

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
