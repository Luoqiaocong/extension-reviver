import { JOB_KEY, recoverPendingRestore, runRestartJob } from "./reviver-core.js";

chrome.runtime.onStartup.addListener(() => {
  void recoverPendingRestore();
});

chrome.runtime.onInstalled.addListener(() => {
  void recoverPendingRestore();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "START_RESTART") return;

  (async () => {
    const { [JOB_KEY]: existing } = await chrome.storage.session.get(JOB_KEY);
    if (existing?.running) {
      sendResponse({ ok: false, error: "已有重启任务正在进行中" });
      return;
    }

    const ids = Array.isArray(message.ids) ? message.ids.filter(Boolean) : [];
    if (!ids.length) {
      sendResponse({ ok: false, error: "未选择任何扩展" });
      return;
    }

    const job = await runRestartJob(ids, { mode: "background" });
    sendResponse({ ok: true, job });
  })().catch((err) => {
    sendResponse({ ok: false, error: err?.message || String(err) });
  });

  return true;
});
