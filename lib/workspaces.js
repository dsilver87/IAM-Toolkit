// Saved workspaces: a named snapshot of what is typed into the tools you have opened, plus the tool to come back to.
// Pure logic (cleaning, merging, matching fields). Reading and filling the page is in workspaces.js.
export const MAX_WS = 20, MAX_NAME = 40, MAX_FIELD = 100000, MAX_TOTAL = 400000;
// Tools whose contents are secrets (generated passwords, pasted tokens): never put in a workspace, so they are never saved or synced.
export const NO_SAVE = ["tools-password-generator", "decoders-jwt"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const cleanWsName = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, MAX_NAME);

// A field is { i: position in the tool's form controls, s: what kind of control it is (so a moved field isn't filled wrongly), v: text or on/off }.
function cleanFields(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const f of list) {
    if (!f || !Number.isInteger(f.i) || f.i < 0 || typeof f.s !== "string") continue;
    if (typeof f.v === "boolean") out.push({ i: f.i, s: f.s.slice(0, 80), v: f.v });
    else if (typeof f.v === "string" && f.v.length <= MAX_FIELD) out.push({ i: f.i, s: f.s.slice(0, 80), v: f.v });
  }
  return out;
}
// Tool ids renamed during 2.0 (old -> new), so saved workspaces keep working.
export const ID_ALIASES = { "saviynt-analytics-builder": "saviynt-sql-query-builder", "tools-lists": "tools-list-editor", "tools-diff": "tools-compare" };
const fixId = (id) => ID_ALIASES[id] || id;

export function cleanWorkspaces(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const w of list) {
    if (!w || typeof w !== "object") continue;
    const name = cleanWsName(w.name), key = name.toLowerCase();
    if (!name || seen.has(key) || typeof w.tool !== "string" || !w.tool) continue;
    const views = {};
    if (w.views && typeof w.views === "object" && !Array.isArray(w.views)) for (const [rawId, fs] of Object.entries(w.views)) { const id = fixId(rawId); const c = cleanFields(fs); if (/^[\w-]{1,80}$/.test(id) && !NO_SAVE.includes(id) && c.length) views[id] = c; }
    if (size(views) > MAX_TOTAL) continue;
    seen.add(key); out.push({ name, tool: fixId(w.tool.slice(0, 80)), saved: DATE.test(w.saved || "") ? w.saved : "", views });
    if (out.length >= MAX_WS) break;
  }
  return out;
}
export const size = (views) => Object.values(views).reduce((n, fs) => n + fs.reduce((m, f) => m + (typeof f.v === "string" ? f.v.length : 1), 0), 0);
export function mergeWorkspaces(existing, incoming) {
  const out = cleanWorkspaces(existing); let added = 0;
  for (const w of cleanWorkspaces(incoming)) { if (out.length >= MAX_WS) break; if (!out.some((x) => x.name.toLowerCase() === w.name.toLowerCase())) { out.push(w); added++; } }
  return { list: out, added };
}

// Keep only fields worth saving, and stay under the size limits. Returns { views, skipped } where skipped counts fields left out for size.
export function limitViews(views) {
  const out = {}; let total = 0, skipped = 0;
  for (const [id, fs] of Object.entries(views)) {
    for (const f of fs) {
      const n = typeof f.v === "string" ? f.v.length : 1;
      if (n > MAX_FIELD || total + n > MAX_TOTAL) { skipped++; continue; }
      total += n; (out[id] ||= []).push(f);
    }
  }
  return { views: out, skipped };
}

// stored: saved fields. current: [{ s }] for the controls now on the page, in order. Returns [{ f, index }]: which control each saved field goes to.
export function matchFields(stored, current) {
  const used = new Set(), out = [];
  const rest = [];
  for (const f of stored) { if (current[f.i] && current[f.i].s === f.s && !used.has(f.i)) { used.add(f.i); out.push({ f, index: f.i }); } else rest.push(f); }
  for (const f of rest) { const j = current.findIndex((c, k) => !used.has(k) && c.s === f.s); if (j >= 0) { used.add(j); out.push({ f, index: j }); } }
  return out;
}
