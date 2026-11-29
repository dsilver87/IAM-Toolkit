// Autosave of in-progress builders so a closed tab or restart doesn't lose work.
// One text per builder kind in chrome.storage.local ("drafts"). Writes start only after the stored draft has been restored.
const KEY = "drafts";
const all = async () => { try { return (await chrome.storage.local.get(KEY))[KEY] || {}; } catch { return {}; } };
export function createDraft(kind, restore) {
  let ready = false, timer = null, pending = null;
  const write = async (text) => { try { const d = await all(); if (text) d[kind] = text; else delete d[kind]; await chrome.storage.local.set({ [KEY]: d }); } catch {} };
  (async () => { const t = (await all())[kind]; if (t) { try { restore(t); } catch {} } ready = true; if (pending !== null) { draftSave(pending); } })();
  function draftSave(text) {
    if (!ready) { pending = text; return; }
    pending = null; clearTimeout(timer); timer = setTimeout(() => write(text || ""), 400);
  }
  return { save: draftSave };
}
export async function clearDrafts() { try { await chrome.storage.local.remove(KEY); } catch {} }
