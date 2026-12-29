# DeepSeek Harness 输入预测

[English](README.md) · [兼容性](docs/compatibility.md) · [发布检查表](docs/release-checklist.md)

默认单列显示最多三条建议。点一下追加到草稿，再点一下取消；可以连选几条，改好以后自己发送。插件只调用 `setDraft`，不提交消息。

![网页端合成会话：设置、多选、取消与换一组](docs/demo/composer-predictions.gif)

0.3.0 从靠近输入框的一行开始展开，发送时逐行收起。选中时细线展开，取消时收回。换一组时保留原建议，直到新建议到达。

[浅色](docs/screenshots/composer-predictions-light.png) · [深色](docs/screenshots/composer-predictions.png)。截图和动图均来自网页端 0.4.0-rc.1 的脚本模型合成会话，本版未在桌面端实测。

## 使用

- 点左侧光标星芒暂停或恢复，点右侧滑杆展开五项设置，按 Esc 收起并回到滑杆。自动模式在打开空闲会话或回复结束时检查；中断后以宿主已记录的可见回复为准。手动模式只在点击生成时请求。选项保存在当前站点本地，可选 1–4 条、单列或响应式多列。跟随模式下界面看浏览器语言，建议看最近含汉字或拉丁字母的用户消息；可指定中文或英文。
- 多选不会认领手打的同名行。原稿或版本变化、隐藏、刷新、切换设置后，旧文字保留，不再允许撤回。确认模式遇到不同的非空草稿，需要 5 秒内再选同一条。替换模式立即覆盖。版本不可信、输入法组字、附件、引用和非普通输入态可能阻止写入。
- Tab / Shift+Tab 沿用原焦点顺序，不接管输入框。卡内用方向键和 Home / End 导航，松开 Enter 填入，Esc 返回编辑器。超过两行可悬停或聚焦读全文，支持系统减弱动效。

## 安装、升级与回滚

先停止宿主。需要 Node 22+ 和已初始化的配置。将 [0.3.0 安装包](https://github.com/xuhuawork/dsh-composer-predictions/releases/tag/v0.3.0) 解压到新的固定目录，确保能解析 `package.json` 所列的宿主依赖（例如放在配置目录内，与 `node_modules` 同级）。安装器不会代装依赖。在解压出的 `package/` 下执行：

```sh
# DSH_HOME 默认是 ~/.dsh。桌面端将 web 换成 desktop。
node scripts/install.mjs --profile web --dry-run
node scripts/install.mjs --profile web
# 重启生效。以后如需卸载，先停机再运行：
node scripts/install.mjs --profile web --uninstall
```

软链接指向的目录不能删除。升级时保留旧目录，在新版本目录内执行前两条命令。安装器备份配置清单（`package.json.bak-*`），只更新链接与注册一致的本地安装。遇到真实文件、目录、外来链接或注册冲突会停止，请用原安装工具处理。回滚时先用本版卸载，再从保留的旧目录重新安装，最后重启。源码目录可运行 `npm run check`，安装包不含测试。

## 数据和费用

本地可能遍历热会话的全部事件，冷会话通过观察接口读取。默认取最近 6 条非空用户和助手正文，从新到旧合计最多 12,000 个 UTF-16 码元。正文自身可能含敏感信息。草稿、二进制、推理块、工具块不作为预测上下文。另有独立系统指令、含 JSON 的一条用户消息，刷新可附已有建议（协议上限 12 条）；宿主调用另带会话 ID、用途和模型控制参数。不追加聊天记录，不承诺免费或服务商缓存不变。

`cordis.patch.yml` 保留 `maxMessages`、`maxInputChars`、`maxOutputTokens`（512）、`timeoutMs`（30000，协作式取消）。优先尝试指定的 `provider` 和 `model`，准备失败可能转到会话模型或默认模型。使用前核对各路由费用。进程内最多缓存 64 组成功结果，按会话、轮次和语言区分。换一组绕过缓存；自动请求、重试、淘汰、重启和取消都可能产生费用。

## 社区

[Awesome DSH](https://awesome-dsh-plugin.com/zh/p/xuhuawork/dsh-composer-predictions/) · [dsh.so](https://www.dsh.so/zh/artifact/dsh-composer-predictions-xuhuawork/?ref=badge) · [DSH Hub](https://dsh-hub.cc/plugins/xuhuawork/dsh-composer-predictions) · [dshfind](https://dshfind.com/zh/plugins/xuhuawork/dsh-composer-predictions) · [LINUX DO](https://linux.do) · [反馈](https://github.com/xuhuawork/dsh-composer-predictions/issues)

姐妹项目：[桌面版](https://github.com/xuhuawork/hermes-composer-predictions) · [OpenClaw](https://github.com/xuhuawork/openclaw-composer-predictions) · [更新记录](docs/CHANGELOG.md) · MIT
