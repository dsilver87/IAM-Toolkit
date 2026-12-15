// Storage for the Reference page: entries live in the saved-items list ("savedRules") under the kinds in lib/reference.js.
import { SECTIONS, toEntry, fromSaved, validate, mergeEntries } from "./lib/reference.js";
const KEY = "savedRules";
const all = async () => { try { return (await chrome.storage.local.get(KEY))[KEY] || []; } catch { return []; } };
const put = async (l) => { try { await chrome.storage.local.set({ [KEY]: l }); } catch {} };
const sec = (id) => SECTIONS.find((s) => s.id === id);

export async function loadRef(id) { const s = sec(id); return (await all()).filter((x) => x.kind === s.kind).map(fromSaved).filter(Boolean); }
export async function countRef() { const l = await all(); return Object.fromEntries(SECTIONS.map((s) => [s.id, l.filter((x) => x.kind === s.kind).length])); }
export async function addRef(id, e) {
  const s = sec(id), l = await all(), cur = l.filter((x) => x.kind === s.kind).map(fromSaved).filter(Boolean), v = validate(s, e, cur);
  if (v !== "ok") return v; l.push(toEntry(s.kind, e)); await put(l); return "ok";
}
export async function updateRef(id, old, e) {
  const s = sec(id), l = await all(), idx = l.findIndex((x) => x.kind === s.kind && (fromSaved(x) || {}).name === old.name && (fromSaved(x) || {}).key === old.key);
  if (idx < 0) return "That entry has changed or been deleted.";
  const cur = l.filter((x) => x.kind === s.kind).map(fromSaved).filter(Boolean), self = cur.find((c) => c.name === old.name && c.key === old.key), v = validate(s, e, cur, self);
  if (v !== "ok") return v; l[idx] = toEntry(s.kind, e); await put(l); return "ok";
}
export async function removeRef(id, e) { const s = sec(id); await put((await all()).filter((x) => !(x.kind === s.kind && (fromSaved(x) || {}).name === e.name && (fromSaved(x) || {}).key === e.key))); }
export async function importRef(id, entries) { const r = mergeEntries(await all(), sec(id), entries); await put(r.list); return r; }

// A small in-memory copy for the suggestion lists, which need answers straight away. Kept current by storage changes.
export const refCache = { endpoints: [], customprops: [] };
const fill = async () => { for (const s of SECTIONS) refCache[s.id] = await loadRef(s.id); };
fill(); try { chrome.storage.onChanged.addListener((c) => { if (c[KEY]) fill(); }); } catch {}
export const customPropLabel = (optionText) => { const m = /^customproperty(\d+)$/i.exec(optionText); const e = m && refCache.customprops.find((x) => x.key === String(Number(m[1]))); return e ? e.name : ""; };

// Which Reference section the page should open on (set by "Manage endpoints…").
export const openReferenceAt = (id) => { try { chrome.storage.local.set({ refLast: { id } }); } catch {} location.hash = "reference"; };
