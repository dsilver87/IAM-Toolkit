// "My snippets": snippets of fill text you save from the Insert menu. Kept in the same storage list as saved sets, kind "fill-item".
const KEY = "savedRules", KIND = "fill-item";
const all = async () => { try { return (await chrome.storage.local.get(KEY))[KEY] || []; } catch { return []; } };
const put = async (l) => { try { await chrome.storage.local.set({ [KEY]: l }); } catch {} };
export async function loadItems() { return (await all()).filter((s) => s.kind === KIND && s.text); }
export async function addItem(name, text) {
  const n = String(name).trim(); if (!n || n.length > 60 || !String(text).trim()) return false;
  const l = (await all()).filter((s) => !(s.kind === KIND && (s.name || "") === n));
  l.push({ kind: KIND, text, name: n }); await put(l); return true;
}
export async function removeItem(name, text) { await put((await all()).filter((s) => !(s.kind === KIND && (s.name || "") === (name || "") && s.text === text))); }
// Edit an item in place (keeps its position). Returns "ok", "invalid", "exists" (another item has that name) or "gone".
export async function updateItem(oldName, oldText, name, text) {
  const n = String(name).trim(); if (!n || n.length > 60 || !String(text).trim()) return "invalid";
  const l = await all(), idx = l.findIndex((s) => s.kind === KIND && (s.name || "") === (oldName || "") && s.text === oldText); if (idx < 0) return "gone";
  if (l.some((s, i) => i !== idx && s.kind === KIND && (s.name || "") === n)) return "exists";
  l[idx] = { kind: KIND, text, name: n }; await put(l); return "ok";
}
// Move the snippet at position `from` to position `to` within the snippets (other saved kinds keep their places).
export async function moveItem(from, to) {
  const l = await all(), idx = l.map((s, i) => (s.kind === KIND && s.text ? i : -1)).filter((i) => i >= 0), items = idx.map((i) => l[i]);
  if (from < 0 || from >= items.length || to < 0 || to >= items.length || from === to) return;
  const [m] = items.splice(from, 1); items.splice(to, 0, m); idx.forEach((i, k) => { l[i] = items[k]; }); await put(l);
}

// Insert a snippet into the fill box you were last in (found again by its label, since boxes are redrawn); with none, copy it instead.
let lastFill = "";
export const trackFill = (el) => { lastFill = el.getAttribute("aria-label") || ""; };
export function insertSnippet(text) {
  const el = lastFill ? [...document.querySelectorAll("input[aria-label]")].find((x) => x.getAttribute("aria-label") === lastFill) : null;
  if (el && el.isConnected) {
    const a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? a;
    el.value = el.value.slice(0, a) + text + el.value.slice(b); el.focus(); el.setSelectionRange(a + text.length, a + text.length); el.dispatchEvent(new Event("input", { bubbles: true })); return "Inserted";
  }
  try { navigator.clipboard.writeText(text); } catch {}
  return "Copied";
}
