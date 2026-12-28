export const RESTART_GAP_MS = 300;
export const BETWEEN_EXT_MS = 120;
export const PENDING_RESTORE_KEY = "pendingRestoreId";
export const JOB_KEY = "job";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Persist job progress in session storage so the popup stays in sync
 * across background and fallback execution.
 */
async function updateJob(patch) {
  const { [JOB_KEY]: current = {} } = await chrome.storage.session.get(JOB_KEY);
  const next = { ...current, ...patch };
  await chrome.storage.session.set({ [JOB_KEY]: next });
  return next;
}

/**
 * Recover an extension if Chrome or the popup closed right between disable and re-enable.
 */
export async function recoverPendingRestore() {
  const { [PENDING_RESTORE_KEY]: pendingId } = await chrome.storage.local.get(PENDING_RESTORE_KEY);
  if (!pendingId) return;

  try {
    const info = await chrome.management.get(pendingId);
    if (!info.enabled) {
      await chrome.management.setEnabled(pendingId, true);
    }
  } catch {
    // Ignore if the extension was uninstalled.
  } finally {
    await chrome.storage.local.remove(PENDING_RESTORE_KEY);
  }
}

async function restartOne(id) {
  const target = await chrome.management.get(id);
  if (!target.mayDisable) {
    throw new Error("受策略保护，不允许停用");
  }

  await chrome.storage.local.set({ [PENDING_RESTORE_KEY]: id });
  try {
    await chrome.management.setEnabled(id, false);
    await sleep(RESTART_GAP_MS);
    await chrome.management.setEnabled(id, true);

    const after = await chrome.management.get(id);
    if (!after.enabled) {
      throw new Error("重新开启后仍是停用状态");
    }
    return { id, name: target.name, ok: true };
  } catch (err) {
    // Best-effort attempt to restore if disabling succeeded before throwing.
    try {
      const current = await chrome.management.get(id);
      if (!current.enabled) {
        await chrome.management.setEnabled(id, true);
      }
    } catch {
      // Surface original failure below.
    }
    return { id, name: target.name, ok: false, error: err?.message || String(err) };
  } finally {
    await chrome.storage.local.remove(PENDING_RESTORE_KEY);
  }
}

export async function runRestartJob(ids, { mode = "background" } = {}) {
  const results = [];
  await chrome.storage.session.set({
    [JOB_KEY]: {
      running: true,
      mode,
      total: ids.length,
      done: 0,
      currentName: "",
      results: [],
      finishedAt: null
    }
  });

  try {
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      let displayName = id;
      try {
        const info = await chrome.management.get(id);
        displayName = info.name;
      } catch {
        results.push({ id, name: id, ok: false, error: "扩展不存在或已被移除" });
        await updateJob({ done: i + 1, currentName: displayName, results: [...results] });
        continue;
      }

      await updateJob({ currentName: displayName });
      const res = await restartOne(id);
      results.push(res);
      await updateJob({ done: i + 1, currentName: displayName, results: [...results] });

      if (i < ids.length - 1) {
        await sleep(BETWEEN_EXT_MS);
      }
    }
  } finally {
    await updateJob({
      running: false,
      currentName: "",
      finishedAt: Date.now()
    });
  }

  const { [JOB_KEY]: finalJob } = await chrome.storage.session.get(JOB_KEY);
  return finalJob;
}
