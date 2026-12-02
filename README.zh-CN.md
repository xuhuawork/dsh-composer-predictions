# dsh-composer-predictions（DeepSeek Harness 输入预测插件）

> **源自沈序桦（Shen Xuhua）研发并合入 Hermes 官方插件目录的 [Hermes Composer Predictions](https://github.com/xuhuawork/hermes-composer-predictions) 提示词预测架构，面向 DeepSeek Harness（Desktop / Web）底层双端重构的原生二次开发版本。**
>
> 完整延续同一套 `I✦` 视觉符号体系、四维意图提示词工程（追问 / 精修 / 执行 / 验证）与 `0B` 主会话缓存零损耗旁路范式：每轮回复落定后即刻给出最多 4 枚无截断短标签，悬停预览完整提示词，点击仅写入可编辑草稿，绝不自动抢发。

[![GitHub Stars](https://img.shields.io/github/stars/xuhuawork/dsh-composer-predictions?style=social)](https://github.com/xuhuawork/dsh-composer-predictions) [![dsh.so risk](https://cdn.dsh.so/badge/dsh-composer-predictions-xuhuawork.svg)](https://www.dsh.so/zh/artifact/dsh-composer-predictions-xuhuawork/?ref=badge) [![DSH Hub 已验证](https://img.shields.io/badge/DSH%20Hub-Verified%20已验证-16a34a)](https://dsh-hub.cc/plugins/xuhuawork/dsh-composer-predictions) [![Hermes 官方插件](https://img.shields.io/badge/Hermes%20Desktop-官方插件目录-2563eb)](https://hermes-agent.nousresearch.com/marketplace/composer-predictions) [![反馈与建议](https://img.shields.io/badge/反馈与建议-GitHub%20Issues-4d6bfe)](https://github.com/xuhuawork/dsh-composer-predictions/issues)

![DeepSeek Harness Composer Predictions 实机功能动态演示（流光加载 → 悬停全文 → 点击填草稿 → 5 秒防误覆盖 → 换一组）](./docs/demo/composer-predictions.gif)

<details>
<summary>查看亮色 / 暗色静态高清截图</summary>

![DeepSeek Harness Composer Predictions 亮色界面效果（中文）](./docs/screenshots/composer-predictions-light.png)
![DeepSeek Harness Composer Predictions 暗色界面效果（English）](./docs/screenshots/composer-predictions.png)

</details>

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
- **5 秒防误覆盖锁**：输入框已有不同未发草稿时，首次点击拦截提示，5 秒内再点同一张芯片才执行替换。
- **0B 主会话缓存损耗**：服务端只读提取最近最多 **6 条非空可见问答**（上限 `12,000` 字符），经宿主 `ctx.llm.prepareCall` 发起单次无状态请求（优先最低推理强度以缩短延迟），绝不调用 `session.append(...)`，不发送思考链（reasoning）、工具调用与系统提示词。
- **语言自动跟随 & 换一组零闪烁**：自动跟随你最近一条中文/英文消息，点击「↻ 换一组」平滑替换且自动避开已展示标签；回到未变动旧会话直接复用缓存，零重复调用。
- **纯键盘快捷键（对齐 Hermes 交互）**：
  - **空输入框 `Tab` / `←` / `→` / `Esc`**：按 **`Tab`** 或 **`←`** 依次循环高亮建议并展开完整提示气泡，按 **`→`** 一键填入可编辑草稿（绝不自动发送），按 **`Esc`** 取消高亮。绝不抢占 `Shift+Tab`、输入法拼字、非空草稿光标移动或 `/` `@` 菜单。
  - **直达快捷键**：`Option + 1~4`（Windows/Linux 为 `Alt + 1~4`）随时直达填入对应建议（受 5 秒防误覆盖锁保护），`Option + R` / `Alt + R` 一键换一组。
- **独立轻量小模型路由**：主对话开着较慢/较贵的旗舰模型时，可在插件配置或 `cordis.patch.yml` 中单独指定 `provider` 与 `model`（例如 `deepseek-account` / `deepseek-flash`）专跑旁路预测，省钱又秒出。
- **无框原生胶囊 UI 与 60fps 丝滑微动效**：自动适配 DeepSeek Harness 亮/暗双主题，冷加载采用等高流光骨架胶囊零跳动过渡；点击左侧无框 `I✦` 开关随时暂停（零请求），再次点开立即级联恢复本轮已生成建议，绝不卡顿或消失。

## 本地验证

```sh
npm run check
```

## 许可证

MIT。
