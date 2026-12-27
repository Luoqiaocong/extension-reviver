// Chrome 不提供查询其他扩展 service worker 是否失效的接口，
// 所以这里列出所有启用中的扩展，由用户勾选要重启的（默认勾油猴和 Muse），
// 也可以一键重启全部启用中的扩展。重启 = 关掉再打开，强制重新注册 service worker。
const PRECHECK = /tampermonkey|油猴|muse/i;
const TAMPERMONKEY_ID = "dhdgffkkebhmkfjojejmpbldmpobfkfo";

const listEl = document.getElementById("list");
const logEl = document.getElementById("log");
const restartBtn = document.getElementById("restart");
const allBtn = document.getElementById("all");
const checkAllBtn = document.getElementById("checkAll");
const checkNoneBtn = document.getElementById("checkNone");
const countEl = document.getElementById("count");
let extensions = []; // enabled, type=extension, not self
let busy = false;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function log(text, cls) {
  const line = document.createElement("div");
  if (cls) line.className = cls;
  line.textContent = text;
  logEl.appendChild(line);
  logEl.scrollTop = logEl.scrollHeight;
}

function setBusy(v) {
  busy = v;
  restartBtn.disabled = v;
  allBtn.disabled = v;
  checkAllBtn.disabled = v;
  checkNoneBtn.disabled = v;
  document.querySelectorAll("input[type=checkbox]").forEach((c) => (c.disabled = v));
}

async function refresh() {
  const all = await chrome.management.getAll();
  extensions = all
    .filter((e) => e.id !== chrome.runtime.id && e.type === "extension" && e.enabled && e.mayDisable)
    .sort((a, b) => {
      const pa = PRECHECK.test(a.name) || a.id === TAMPERMONKEY_ID ? 0 : 1;
      const pb = PRECHECK.test(b.name) || b.id === TAMPERMONKEY_ID ? 0 : 1;
      return pa - pb || a.name.localeCompare(b.name);
    });

  listEl.innerHTML = "";
  if (!extensions.length) {
    listEl.textContent = "没有启用中的扩展。";
    restartBtn.disabled = true;
    allBtn.disabled = true;
    return;
  }
  for (const ext of extensions) {
    const row = document.createElement("label");
    row.className = "row";

    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = ext.id;
    box.checked = PRECHECK.test(ext.name) || ext.id === TAMPERMONKEY_ID;
    box.addEventListener("change", updateCount);

    const name = document.createElement("span");
    name.className = "name";
    name.textContent = ext.name;

    const ver = document.createElement("span");
    ver.className = "ver";
    ver.textContent = "v" + ext.version;

    row.append(box, name, ver);
    listEl.appendChild(row);
  }
  restartBtn.disabled = false;
  allBtn.disabled = false;
  allBtn.textContent = `重启全部启用中的 (${extensions.length})`;
  updateCount();
}

function updateCount() {
  const checked = document.querySelectorAll("input[type=checkbox]:checked").length;
  countEl.textContent = `启用中 ${extensions.length} 个 · 已勾 ${checked} 个`;
  restartBtn.textContent = checked ? `重启勾选的插件 (${checked})` : "重启勾选的插件";
}

async function restartOne(ext) {
  await chrome.management.setEnabled(ext.id, false);
  await sleep(300);
  await chrome.management.setEnabled(ext.id, true);
  const after = await chrome.management.get(ext.id);
  if (!after.enabled) throw new Error("打开后仍是停用状态");
}

async function restartList(list) {
  if (busy || !list.length) return;
  setBusy(true);
  logEl.innerHTML = "";
  let ok = 0;
  for (const ext of list) {
    try {
      await restartOne(ext);
      ok++;
      log(`${ext.name} 已重启 ✅`, "ok");
    } catch (e) {
      log(`${ext.name} 失败：${e.message || e}`, "err");
    }
    await sleep(150);
  }
  log(`完成：${ok}/${list.length} 个已重启。已打开的网页可能要刷新，脚本/注入才会恢复。`);
  setBusy(false);
  await refresh();
}

restartBtn.addEventListener("click", () => {
  const checkedIds = new Set(
    [...document.querySelectorAll("input[type=checkbox]:checked")].map((c) => c.value)
  );
  const list = extensions.filter((e) => checkedIds.has(e.id));
  if (!list.length) {
    logEl.innerHTML = "";
    log("先勾选要重启的插件。", "err");
    return;
  }
  restartList(list);
});

allBtn.addEventListener("click", () => restartList(extensions));

checkAllBtn.addEventListener("click", () => {
  document.querySelectorAll("input[type=checkbox]").forEach((c) => (c.checked = true));
  updateCount();
});
checkNoneBtn.addEventListener("click", () => {
  document.querySelectorAll("input[type=checkbox]").forEach((c) => (c.checked = false));
  updateCount();
});

refresh().catch((e) => {
  listEl.textContent = "读取扩展列表失败：" + (e.message || e);
});
