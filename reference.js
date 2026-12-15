// Storage for the Reference page: entries live in the saved-items list ("savedRules") under the kinds in lib/reference.js.
import { SECTIONS, TABLE_KIND, ROW_KIND, toEntry, fromSaved, validate, mergeEntries, mine, parseTable, tableEntry, validateTable, customSection, normBinds, readEntry, normCols } from "./lib/reference.js";
const KEY = "savedRules", OKEY = "refOrder";
const all = async () => { try { return (await chrome.storage.local.get(KEY))[KEY] || []; } catch { return []; } };
const put = async (l) => { try { await chrome.storage.local.set({ [KEY]: l }); } catch {} };
const sectionsOf = (l) => [...SECTIONS, ...l.filter((x) => x.kind === TABLE_KIND).map(parseTable).filter(Boolean).map(customSection)];
const sec = async (id) => sectionsOf(await all()).find((s) => s.id === id);

// Dropdown order per table: "listed" (the order of the table, reorderable) or "az". Stored by table id.
const orders = async () => { try { return (await chrome.storage.local.get(OKEY))[OKEY] || {}; } catch { return {}; } };
export async function loadOrder(id) { return (await orders())[id] === "az" ? "az" : "listed"; }
export async function setOrder(id, mode) { try { await chrome.storage.local.set({ [OKEY]: { ...(await orders()), [id]: mode === "az" ? "az" : "listed" } }); } catch {} }
// Move an entry up (-1) or down (1) within its table, in the listed order.
export async function moveRef(id, e, dir) {
  const s = await sec(id), l = await all(), at = l.map((x, i) => (mine(s)(x) ? i : -1)).filter((i) => i >= 0), pos = at.findIndex((i) => { const r = readEntry(s, l[i]) || {}; return r.name === e.name && r.key === e.key; }), j = pos + dir;
  if (pos < 0 || j < 0 || j >= at.length) return; [l[at[pos]], l[at[j]]] = [l[at[j]], l[at[pos]]]; await put(l);
}
// Drop an entry before or after another one, in the listed order.
export async function moveRefTo(id, e, target, before) {
  const s = await sec(id), l = await all(), at = l.map((x, i) => (mine(s)(x) ? i : -1)).filter((i) => i >= 0), items = at.map((i) => l[i]);
  const at2 = (r) => items.findIndex((x) => { const y = readEntry(s, x) || {}; return y.name === r.name && y.key === r.key; }), from = at2(e); let to = at2(target);
  if (from < 0 || to < 0 || from === to) return; const [it] = items.splice(from, 1); to = at2(target) ; items.splice(before ? to : to + 1, 0, it);
  at.forEach((i, n) => { l[i] = items[n]; }); await put(l);
}
export async function loadSections() { return sectionsOf(await all()); }
export async function loadRef(id) { const s = await sec(id); return s ? (await all()).filter(mine(s)).map((x) => readEntry(s, x)).filter(Boolean) : []; }
export async function countRef() { const l = await all(); return Object.fromEntries(sectionsOf(l).map((s) => [s.id, l.filter(mine(s)).length])); }
export async function addRef(id, e) {
  const s = await sec(id), l = await all(), cur = l.filter(mine(s)).map((x) => readEntry(s, x)).filter(Boolean), v = validate(s, e, cur);
  if (v !== "ok") return v; l.push(toEntry(s.kind, e, s.tableId)); await put(l); return "ok";
}
export async function updateRef(id, old, e) {
  const s = await sec(id), l = await all(), idx = l.findIndex((x) => mine(s)(x) && (readEntry(s, x) || {}).name === old.name && (readEntry(s, x) || {}).key === old.key);
  if (idx < 0) return "That entry has changed or been deleted.";
  const cur = l.filter(mine(s)).map((x) => readEntry(s, x)).filter(Boolean), self = cur.find((c) => c.name === old.name && c.key === old.key), v = validate(s, e, cur, self);
  if (v !== "ok") return v; l[idx] = toEntry(s.kind, e, s.tableId); await put(l); return "ok";
}
export async function removeRef(id, e) { const s = await sec(id); await put((await all()).filter((x) => !(mine(s)(x) && (readEntry(s, x) || {}).name === e.name && (readEntry(s, x) || {}).key === e.key))); }
export async function importRef(id, entries) { const s = await sec(id), r = mergeEntries(await all(), s, entries); await put(r.list); return r; }

// Custom tables: definition + rows. Returns "ok" (with the new id in .id) or a message.
const tablesOf = (l) => l.filter((x) => x.kind === TABLE_KIND).map(parseTable).filter(Boolean);
export async function addTable(d) {
  const l = await all(), v = validateTable(d.title, d.binds, tablesOf(l), null, d.cprops ? null : d.cols); if (v !== "ok") return { msg: v };
  const def = { id: Math.random().toString(36).slice(2, 10), title: d.title.trim(), binds: normBinds(d.binds), heads: d.heads, cprops: !!d.cprops, cols: d.cprops ? [] : normCols(d.cols), valueCol: d.valueCol, hintCol: d.hintCol }; l.push(tableEntry(def)); await put(l); return { msg: "ok", id: "c:" + def.id };
}
export async function updateTable(id, d) {
  const tid = id.replace(/^c:/, ""), l = await all(), v = validateTable(d.title, d.binds, tablesOf(l), tid, d.cprops ? null : d.cols); if (v !== "ok") return v;
  const idx = l.findIndex((x) => x.kind === TABLE_KIND && (parseTable(x) || {}).id === tid); if (idx < 0) return "That table has been deleted.";
  l[idx] = tableEntry({ id: tid, title: d.title.trim(), binds: d.binds, heads: d.heads, cprops: d.cprops, cols: d.cprops ? [] : d.cols, valueCol: d.valueCol, hintCol: d.hintCol }); await put(l); return "ok";
}
export async function removeTable(id) {
  const tid = id.replace(/^c:/, ""); await put((await all()).filter((x) => !(x.kind === TABLE_KIND && (parseTable(x) || {}).id === tid) && !(x.kind === ROW_KIND && (fromSaved(x) || {}).t === tid)));
}

// Custom property labels were briefly kept in a table of your own (1.2.0). They are a built-in table again: move any such table's rows into it, once.
// A table of your own that already uses a built-in table's name is renamed so the names stay distinct.
let migrating = false;
async function migrate() {
  if (migrating) return; const l = await all(), tables = tablesOf(l), old = tables.filter((t) => t.cprops), taken = SECTIONS.map((x) => x.title.toLowerCase()), clash = tables.filter((t) => !t.cprops && taken.includes(t.title.toLowerCase()));
  if (!old.length && !clash.length) return;
  migrating = true;
  try {
    const have = new Set(l.filter((x) => x.kind === "ref-customprop").map((x) => String((fromSaved(x) || {}).key)));
    const out = [];
    for (const x of l) {
      if (x.kind === TABLE_KIND) { const t = parseTable(x); if (t && t.cprops) continue; if (t && clash.some((c) => c.id === t.id)) { out.push(tableEntry({ ...t, title: `${t.title} (own)` })); continue; } }
      if (x.kind === ROW_KIND && old.some((t) => t.id === (fromSaved(x) || {}).t)) { const e = fromSaved(x); if (e && e.key && !have.has(e.key)) { have.add(e.key); out.push(toEntry("ref-customprop", e)); } continue; }
      out.push(x);
    }
    await put(out);
  } finally { migrating = false; }
}

// A small in-memory copy for the suggestion lists, which need answers straight away. Kept current by storage changes.
export const refCache = { endpoints: [], employeetypes: [], customprops: [], extattrs: [], tables: [] };
const fill = async () => {
  await migrate();
  const l = await all(), ord = await orders(), secs = sectionsOf(l), tables = [];
  for (const s of secs) { const rows = l.filter(mine(s)).map((x) => readEntry(s, x)).filter(Boolean); if (!s.custom) refCache[s.id] = rows; if (s.binds && s.binds.length) tables.push({ id: s.id, title: s.title, binds: s.binds.map((b) => b.toLowerCase()), rows: ord[s.id] === "az" ? [...rows].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" })) : rows }); }
  refCache.tables = tables;
};
// The tables whose values are suggested for this attribute / column name (built-in and your own).
export const tablesFor = (attr) => { const a = String(attr ?? "").trim().toLowerCase(); return a ? refCache.tables.filter((t) => t.binds.includes(a)) : []; };
fill(); try { chrome.storage.onChanged.addListener((c) => { if (c[KEY] || c[OKEY]) fill(); }); } catch {}
// The label you gave customproperty65 / extensionAttribute3 (shown beside the attribute in suggestion lists), or "".
export const attrLabel = (optionText) => { const m = /^(customproperty|extensionattribute)(\d+)$/i.exec(String(optionText ?? "")); if (!m) return ""; const rows = refCache[m[1].toLowerCase() === "customproperty" ? "customprops" : "extattrs"], e = rows.find((x) => x.key === String(Number(m[2]))); return e ? e.name : ""; };
export const customPropLabel = attrLabel;

// Which Reference section the page should open on (set by "Manage endpoints…").
export const openReferenceAt = (id) => { try { chrome.storage.local.set({ refLast: { id } }); } catch {} location.hash = "reference"; };
