import { JOB_KEY, recoverPendingRestore, runRestartJob } from "./reviver-core.js";

const PRECHECK = /tampermonkey|油猴|muse/i;
const TAMPERMONKEY_ID = "dhdgffkkebhmkfjojejmpbldmpobfkfo";
const SAVED_IDS_KEY = "savedCheckedIds";

const listEl = document.getElementById("list");
const statusEl = document.getElementById("status");
const restartBtn = document.getElementById("restart");
const allBtn = document.getElementById("all");
const checkDefaultBtn = document.getElementById("checkDefault");
const checkAllBtn = document.getElementById("checkAll");
const checkNoneBtn = document.getElementById("checkNone");
const countEl = document.getElementById("count");
const totalBadgeEl = document.getElementById("totalBadge");

let extensions = [];
let busy = false;

function isPinned(ext) {
  return PRECHECK.test(ext.name) || ext.id === TAMPERMONKEY_ID;
}

function getCheckedIds() {
  return [...document.querySelectorAll('#list input[type="checkbox"]:checked')].map((el) => el.value);
}

async function persistCheckedIds() {
  await chrome.storage.local.set({ [SAVED_IDS_KEY]: getCheckedIds() });
}

function setBusy(isBusy) {
  busy = isBusy;
  const hasItems = extensions.length > 0;
  restartBtn.disabled = isBusy || !hasItems;
  allBtn.disabled = isBusy || !hasItems;
  checkDefaultBtn.disabled = isBusy || !hasItems;
  checkAllBtn.disabled = isBusy || !hasItems;
  checkNoneBtn.disabled = isBusy || !hasItems;
  document.querySelectorAll('#list input[type="checkbox"]').forEach((box) => {
    box.disabled = isBusy;
  });
}

function updateCount() {
  const checked = getCheckedIds().length;
  countEl.textContent = `已勾 ${checked} / ${extensions.length} 个`;
  if (!busy) {
    restartBtn.textContent = checked ? `重启勾选的插件 (${checked})` : "重启勾选的插件";
  }
}

function renderJob(job) {
  statusEl.innerHTML = "";
  if (!job || (!job.running && (!job.results || !job.results.length))) {
    return;
  }

  const head = document.createElement("div");
  head.className = "status-head";
  if (job.running) {
    const label = job.currentName ? `：${job.currentName}` : "";
    const hint = job.mode === "popup" ? "完成前请勿关闭弹窗" : "可随时关闭弹窗";
    head.textContent = `重启中 (${job.done}/${job.total})${label} — ${hint}`;
  } else {
    const okCount = job.results.filter((r) => r.ok).length;
    head.textContent = `完成：${okCount}/${job.results.length} 个已重启`;
  }
  statusEl.appendChild(head);

  for (const item of job.results || []) {
    const row = document.createElement("div");
    row.className = `status-item ${item.ok ? "ok" : "err"}`;
    row.textContent = item.ok ? `✓ ${item.name} 已重启` : `✕ ${item.name}：${item.error}`;
    statusEl.appendChild(row);
  }
  statusEl.scrollTop = statusEl.scrollHeight;
}

function showErrorMessage(text) {
  statusEl.innerHTML = "";
  const row = document.createElement("div");
  row.className = "status-item err";
  row.textContent = text;
  statusEl.appendChild(row);
}

async function refreshList() {
  const [all, stored] = await Promise.all([
    chrome.management.getAll(),
    chrome.storage.local.get(SAVED_IDS_KEY)
  ]);

  const savedSet = Array.isArray(stored[SAVED_IDS_KEY]) ? new Set(stored[SAVED_IDS_KEY]) : null;

  extensions = all
    .filter((e) => e.id !== chrome.runtime.id && e.type === "extension" && e.enabled && e.mayDisable)
    .sort((a, b) => {
      const pa = isPinned(a) ? 0 : 1;
      const pb = isPinned(b) ? 0 : 1;
      return pa - pb || a.name.localeCompare(b.name, "zh-CN");
    });

  totalBadgeEl.textContent = `${extensions.length} 个启用`;
  listEl.innerHTML = "";

  if (!extensions.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "没有可重启的已启用扩展。";
    listEl.appendChild(empty);
    countEl.textContent = "已勾 0 / 0 个";
    allBtn.textContent = "重启全部启用中的";
    setBusy(false);
    return;
  }

  for (const ext of extensions) {
    const row = document.createElement("label");
    row.className = "row";

    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = ext.id;
    box.checked = savedSet ? savedSet.has(ext.id) : isPinned(ext);
    box.addEventListener("change", () => {
      updateCount();
      void persistCheckedIds();
    });

    const nameWrap = document.createElement("span");
    nameWrap.className = "name-wrap";

    const name = document.createElement("span");
    name.className = "name";
    name.textContent = ext.name;
    nameWrap.appendChild(name);

    if (isPinned(ext)) {
      const tag = document.createElement("span");
      tag.className = "pin-tag";
      tag.textContent = "常用";
      nameWrap.appendChild(tag);
    }

    const ver = document.createElement("span");
    ver.className = "ver";
    ver.textContent = `v${ext.version}`;

    row.append(box, nameWrap, ver);
    listEl.appendChild(row);
  }

  allBtn.textContent = `重启全部启用中的 (${extensions.length})`;
  updateCount();
  setBusy(busy);
}

async function startRestart(ids) {
  if (busy) return;
  if (!ids.length) {
    showErrorMessage("请先勾选要重启的插件。");
    return;
  }

  setBusy(true);
  restartBtn.textContent = "正在重启…";
  try {
    const res = await chrome.runtime.sendMessage({ type: "START_RESTART", ids });
    if (res && !res.ok) {
      showErrorMessage(res.error || "启动重启失败");
      setBusy(false);
      updateCount();
    }
  } catch (err) {
    // Background service worker failed to wake/connect; check if it started anyway, else run locally.
    const { [JOB_KEY]: currentJob } = await chrome.storage.session.get(JOB_KEY);
    if (currentJob?.running) return;

    try {
      await runRestartJob(ids, { mode: "popup" });
    } catch (fallbackErr) {
      showErrorMessage(`启动失败：${fallbackErr?.message || err?.message || err}`);
      setBusy(false);
      updateCount();
    }
  }
}

restartBtn.addEventListener("click", () => {
  void startRestart(getCheckedIds());
});

allBtn.addEventListener("click", () => {
  void startRestart(extensions.map((e) => e.id));
});

checkDefaultBtn.addEventListener("click", () => {
  document.querySelectorAll('#list input[type="checkbox"]').forEach((box) => {
    const ext = extensions.find((e) => e.id === box.value);
    box.checked = ext ? isPinned(ext) : false;
  });
  updateCount();
  void persistCheckedIds();
});

checkAllBtn.addEventListener("click", () => {
  document.querySelectorAll('#list input[type="checkbox"]').forEach((box) => {
    box.checked = true;
  });
  updateCount();
  void persistCheckedIds();
});

checkNoneBtn.addEventListener("click", () => {
  document.querySelectorAll('#list input[type="checkbox"]').forEach((box) => {
    box.checked = false;
  });
  updateCount();
  void persistCheckedIds();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "session" || !changes[JOB_KEY]) return;
  const job = changes[JOB_KEY].newValue;
  renderJob(job);

  const wasBusy = busy;
  setBusy(Boolean(job?.running));
  if (!job?.running) {
    updateCount();
    if (wasBusy) {
      void refreshList();
    }
  }
});

async function init() {
  try {
    await recoverPendingRestore();
    const { [JOB_KEY]: job } = await chrome.storage.session.get(JOB_KEY);
    busy = Boolean(job?.running);
    await refreshList();
    renderJob(job);
    setBusy(busy);
    if (!busy) updateCount();
  } catch (err) {
    listEl.innerHTML = "";
    const empty = document.createElement("div");
    empty.className = "empty err";
    empty.textContent = `读取扩展列表失败：${err?.message || err}`;
    listEl.appendChild(empty);
  }
}

void init();
