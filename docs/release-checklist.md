# Release checklist · 0.3.0 / 发布检查表

Repeat on each target build with a disposable profile, a scripted adapter and synthetic content. Never use a personal session for screenshots. See [compatibility](compatibility.md) for actual coverage.

- [ ] Verify the package name, Cordis patch, `./client`, `./remote`, `./typert` and optional `language` in both strict request schemas. Check `npm run check`, `npm pack --json`, tar paths, file hashes and absence of test profiles, logs and local scripts.
- [ ] Check dry-run, install, upgrade, backup, failed-write recovery and uninstall. Reject real files/directories, foreign links, mismatched registrations and invalid profiles. Verify peer resolution and restart before checking the dock on each target.
- [ ] Confirm three borderless rows. Select two, deselect in either order. Verify an identical typed line survives. Repeat with whitespace, CR/LF, manual edits, references, attachments, active composition, stale revisions, read and write failure. Confirm needs the same draft within five seconds; Replace must still reject unsafe input.
- [ ] Verify arrow/Home/End navigation, Enter release with no send, Escape and native Tab order. Check long prompts, narrow windows, both themes and reduced motion. Check 420 ms open / 320 ms close, row delays 68/52 ms and column delays 24/20 ms, no replay on selection and zero final footprint.
- [ ] Count provider calls for normal, visible stop and empty stop (1/1/0 for fresh turns). Check Manual (0 automatic), pause, refresh, simultaneous windows, cold read disposal, switching away and back, unloading and late responses. Inspect the request body, not just the UI.
- [ ] Open the same turn twice, cold and hot. Close neither, either or both windows; check surviving subscribers get one shared prediction. Dispose the session and deliver an old observation after a newer hot turn: no stale cache writes.
- [ ] Confirm redaction, independent review and owner authorization before publication. No catalog status carries forward automatically.

## 中文

各端用独立配置、脚本模型和合成内容复测。实际覆盖见[兼容性](compatibility.md)。

- [ ] 核对包名、版本、入口、协议、依赖和文件摘要。运行 `npm run check` 和 `npm pack --json`，排除配置、日志及测试材料。
- [ ] 验证预演、安装、升级、备份、失败回滚、卸载和重启加载。真实目录、文件、外来链接、注册冲突或越界配置必须拒绝。
- [ ] 默认三条单列；多选撤回应保留同名手打行及空白。验证五秒确认、编辑失效、引用、附件、组字、错误版本与写入失败。
- [ ] 检查原生 Tab、方向键、Home/End、Enter 松开不发送、Esc 归焦、短窗五设置、亮暗主题与减弱动效。核对展开、吸合及逐行动画。
- [ ] 核对请求正文、停止、手动模式、暂停、刷新、双窗共享、取消、切换会话、卸载和迟到结果。复核素材脱敏、独立评审和发布授权。
