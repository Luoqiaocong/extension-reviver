# Extension Reviver / 插件复活按钮

A tiny Chrome extension that restarts other extensions whose Manifest V3 service worker has gone inactive and won't wake up — no more digging through `chrome://extensions` toggling switches one by one.

一个极小的 Chrome 扩展，专门重启那些 Manifest V3 service worker 失效/假死、唤不醒的插件，不用再去扩展页一个个关掉再打开。

## Why / 为什么做这个

Since Manifest V3, an extension's background script is a service worker that Chrome stops after ~30 seconds idle. Normally the next event wakes it. Sometimes it doesn't wake: the extension looks enabled, `chrome://extensions` shows "service worker (inactive)", but it simply doesn't work until you disable and re-enable it. This happens to popular extensions too (Tampermonkey is a frequent victim).

MV3 之后扩展后台是 service worker，闲置约 30 秒就被 Chrome 停掉，正常情况下有事件会唤醒。但有时唤不醒：扩展看着是启用状态，扩展页显示「service worker（无效）」，就是不干活，必须关掉再打开才恢复。油猴这类常用插件也经常中招。

Chrome provides no API to check whether another extension's service worker is dead, so this tool lists all enabled extensions and lets you restart the ones you pick — or all of them at once.

Chrome 没有提供查询其他扩展 service worker 是否失效的接口，所以这个工具列出全部启用中的扩展，由你勾选重启，或者一键全部重启。

## Features / 功能

- Lists all enabled extensions with versions / 列出全部启用中的扩展及版本号
- Tampermonkey and Muse are pre-checked and pinned to the top (plus a one-click "常用" preset) / 默认勾选油猴和 Muse 并置顶（支持一键切回「常用」）
- Remembers your custom selection locally / 本地记住你勾选的扩展组合
- Runs the disable/re-enable queue in `background.js` (with automatic local fallback in `popup.js` if Chrome fails to wake the service worker), plus startup recovery if Chrome exits unexpectedly / 重启队列优先在 `background.js` 后台执行（若 Chrome 未唤醒后台 service worker，会自动降级到弹窗本地执行），异常中断后也会自动恢复停用的插件
- Restart selected extensions, or all enabled ones / 重启勾选的，或一键重启全部
- Verifies each restart actually re-enabled the extension and reports failures honestly / 逐个验证是否真的打开，失败会明确报错
- No network access, no data collection; only uses `management` and `storage` permissions / 无联网、不收集数据，仅申请 `management` 和 `storage` 权限

## Install / 安装

This extension is not on the Chrome Web Store (the `management` permission makes review painful), so load it unpacked:

这个扩展没上 Chrome 商店（`management` 权限审核很麻烦），本地加载即可：

1. Download this repository (Code → Download ZIP) and unzip it somewhere permanent. / 下载本仓库 ZIP 并解压到固定位置。
2. Open `chrome://extensions/` and turn on **Developer mode**. / 打开 `chrome://extensions/`，开启「开发者模式」。
3. Click **Load unpacked** and select the unzipped folder. / 点「加载已解压的扩展程序」，选解压出的文件夹。
4. Pin it to the toolbar. / 把它固定到工具栏。

Chrome will warn that it can "manage your apps, extensions, and themes" — that is the standard wording for the `management` permission, which is exactly what lets it toggle other extensions (`storage` is only used locally to save your selection and restart progress). The entire logic lives in `popup.js`, `background.js`, and `reviver-core.js`; read them before trusting it.

安装时 Chrome 会提示它能「管理您的应用、扩展程序和主题背景」，这是 `management` 权限的固定话术，它就是靠这个权限开关其他插件（`storage` 仅用于在本地保存勾选记录和重启进度）。全部逻辑都在 `popup.js`、`background.js` 和 `reviver-core.js` 三个文件里，不放心可以先看代码。

## Usage / 使用

Click the toolbar icon, tick the extensions that are misbehaving, and hit **Restart selected** — or **Restart all enabled** when you don't know which one died.

点工具栏图标，勾选出问题的插件，点「重启勾选的插件」；不知道谁死了就点「重启全部启用中的」。

Notes:

- Safe to close the popup after clicking restart — `background.js` finishes the queue in the background and syncs progress if you reopen it. / 点完重启后可随时关闭弹窗，后台会自动跑完队列，重开弹窗即可看到结果。
- Restarting a proxy/VPN extension may drop your connection for a few seconds; a password manager may ask you to unlock again. / 代理类插件重启可能断网几秒；密码管理器可能要重新解锁。
- After restarting Tampermonkey, reload already-open pages so scripts re-inject. / 油猴重启后刷新已打开的网页，脚本才会重新注入。
- Chrome may occasionally warn about developer-mode extensions on startup; choose to keep it. / Chrome 启动时可能弹开发者模式扩展提示，选保留。

## Limitations / 局限

This is a workaround, not a cure. If extensions keep fake-dying, the root cause is usually a corrupted Chrome profile (lost service worker registrations, bloated Service Worker cache). A fresh profile is the real fix.

这只是治标。插件反复假死，根源通常是 Chrome 配置文件损坏（service worker 注册记录丢失、缓存臃肿），换新配置文件才是根治。

## License

[MIT](LICENSE)
