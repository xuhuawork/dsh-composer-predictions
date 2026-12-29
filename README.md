# Composer Predictions for DeepSeek Harness

[简体中文](README.zh-CN.md) · [Compatibility](docs/compatibility.md) · [Release checks](docs/release-checklist.md)

Choose what to ask next. By default, up to three suggestions appear in a single column. Select several, select again to undo, then edit and send yourself. The plugin only calls `setDraft`, never submit.

![Web: settings, multi-select, undo and refresh in a scripted session](docs/demo/composer-predictions.gif)

In 0.3.0 the rows appear from the input edge and fold back when you send. A fine line marks each selection. Refresh keeps the old rows visible while replacements load.

[Light](docs/screenshots/composer-predictions-light.png) · [Dark](docs/screenshots/composer-predictions.png) — screenshots and recording from Web 0.4.0-rc.1 with a scripted provider. The final build was not tested on Desktop.

## Controls

- Use the cursor and star to pause or resume. Open the sliders for five settings; Escape returns focus to the button. Auto checks when an idle session opens and after a reply, including stopped replies with visible message text. Manual waits for Generate. Choose 1–4 suggestions, list or responsive grid, and Auto, Chinese or English. Auto uses browser language for controls and the last user text containing Latin or Han letters for suggestions. Preferences are local to this browser origin.
- Multi appends even if you typed identical text. Undo requires an unchanged draft and revision. Editing, hiding, refreshing or changing settings releases ownership without removing text. Confirm asks twice within five seconds for a different nonempty draft. Replace overwrites immediately. Missing revisions, composition, attachments, quotes and non-plain input can prevent insertion.
- Tab and Shift+Tab keep host order. Within suggestions use arrows, Home/End, release Enter to insert or Escape to return. Focus or hover for overflow. Reduced motion follows the system.

## Install, upgrade and roll back

Stop the host. Use Node 22+ and an initialized profile. Extract [the 0.3.0 tarball](https://github.com/xuhuawork/dsh-composer-predictions/releases/tag/v0.3.0) into a new permanent directory where Node can resolve the host peers listed in `package.json` (for example, under the profile alongside `node_modules`). The installer does not install dependencies. From the extracted `package/` run:

```sh
# DSH_HOME defaults to ~/.dsh. Use desktop instead of web for Desktop.
node scripts/install.mjs --profile web --dry-run
node scripts/install.mjs --profile web
# Restart to apply. To uninstall later, stop the host first:
node scripts/install.mjs --profile web --uninstall
```

Keep the linked folder. To upgrade, keep the old folder too and run the first two commands from the new version. The installer backs up the profile manifest (`package.json.bak-*`) and updates only matching local links and registrations. It refuses real files, directories, foreign links and conflicting registrations. Use the original manager for those installs. To roll back, uninstall with this version, reinstall the previous version from its saved folder and restart. Run `npm run check` from source, not the tarball.

## Data and cost

Local extraction can scan **all** hot events or observe a cold session. Default outbound conversation text: latest 6 nonempty user/assistant messages, combined 12,000 UTF-16 units, newest first for budgeting. Text may itself contain sensitive material. No draft, binary, reasoning or tool blocks are requested. A separate system instruction and one JSON-bearing user message add overhead; refresh can include previous prompts (protocol limit 12). The host call also receives session ID, purpose and model controls. This does not append to chat; it does **not** guarantee free calls or unchanged provider cache metrics.

`cordis.patch.yml`: `maxMessages`, `maxInputChars`, `maxOutputTokens` (512), `timeoutMs` (30000, cooperative cancellation). Optional `provider` + `model` precede the session route and host default on preparation failure. Check all routes before use. A 64-entry process cache keys successful predictions by session, turn signature and language. Refresh bypasses it. Auto, retries, eviction, restart and cancellation can incur provider charges.

## Community

[Awesome DSH](https://awesome-dsh-plugin.com/p/xuhuawork/dsh-composer-predictions/) · [dsh.so](https://www.dsh.so/artifact/dsh-composer-predictions-xuhuawork/?ref=badge) · [DSH Hub](https://dsh-hub.cc/plugins/xuhuawork/dsh-composer-predictions) · [dshfind](https://dshfind.com/en/plugins/xuhuawork/dsh-composer-predictions) · [LINUX DO](https://linux.do) · [Issues](https://github.com/xuhuawork/dsh-composer-predictions/issues)

Sister projects: [Desktop](https://github.com/xuhuawork/hermes-composer-predictions) · [OpenClaw](https://github.com/xuhuawork/openclaw-composer-predictions) · [Changelog](docs/CHANGELOG.md) · MIT
