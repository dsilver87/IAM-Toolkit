// "My items": snippets of fill text you save from the Insert menu. Kept in the same storage list as saved sets, kind "fill-item".
const KEY = "savedRules", KIND = "fill-item";
const all = async () => { try { return (await chrome.storage.local.get(KEY))[KEY] || []; } catch { return []; } };
const put = async (l) => { try { await chrome.storage.local.set({ [KEY]: l }); } catch {} };
export async function loadItems() { return (await all()).filter((s) => s.kind === KIND && s.text); }
export async function addItem(name, text) {
  const n = String(name).trim().slice(0, 60); if (!n || !String(text).trim()) return false;
  const l = (await all()).filter((s) => !(s.kind === KIND && (s.name || "") === n));
  l.push({ kind: KIND, text, name: n }); await put(l); return true;
}
export async function removeItem(name, text) { await put((await all()).filter((s) => !(s.kind === KIND && (s.name || "") === (name || "") && s.text === text))); }
