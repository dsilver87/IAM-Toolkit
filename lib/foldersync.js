// Settings sync folder: keeps saved items and settings as small separate files in a folder you choose, so a reinstall or
// another computer can pick them up, and two computers editing different items never overwrite each other. Layout:
//   iam-toolkit-sync/saved/<kind> - <name> [id].json      one file per saved item (also workflows/, workspaces/, merge-csv-setups/,
//   accent-pairs/, find-and-replace/, csv-quick-adds/)     with the same shape: { app, format, key, value }
//   iam-toolkit-sync/options.json                          theme, accent, examples on/off, time zone pins, Reference order
//   iam-toolkit-sync/_deleted/...                          where a deleted item's file goes, so a mistake can be undone
// An older single file (iam-toolkit-sync.json, the same format as Export backup) is read once and then renamed .old.json.
// Pure logic, no browser APIs, so it can be tested.
//
// Every saved thing is a keyed item: a saved rule, a colour pair, a Merge CSV setup, or one setting (theme, accent, …).
// A sync compares three things for each item: this browser, the folder, and what both looked like the last time they agreed
// (the "base"). Whichever side changed wins. A deletion on one side is passed to the other only if the item hasn't changed
// since the last agreement. If both sides changed the same item, this browser wins.
import { buildBackup, parseBackup, cleanPairs } from "./backup.js";
import { cleanCombos } from "./csvmerge.js";
import { cleanFindPresets } from "./findreplace.js";
import { cleanWorkflows } from "./workflows.js";
import { cleanWorkspaces } from "./workspaces.js";
import { cleanQuickAdds, cleanPins, cleanBool } from "./extras.js";

export const SYNC_FILE = "iam-toolkit-sync.json";
export const PREV_FILE = "iam-toolkit-sync.previous.json";
export const OLD_FILE = "iam-toolkit-sync.old.json";
export const ROOT = "iam-toolkit-sync", OPTIONS = "options.json";
// A short fingerprint of a value, the same whatever order its keys are in (the browser hands stored objects back with their keys in a different order).
const stable = (v) => (Array.isArray(v) ? `[${v.map(stable).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}` : JSON.stringify(v === undefined ? null : v));
const sig = (v) => { const s = stable(v); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return `${(h >>> 0).toString(36)}:${s.length}`; };

// state: { savedRules[], theme, accent, accent2, accentPairs[], mergeCombos[], refOrder{} }  ->  Map key -> value
export function toItems(st) {
  const m = new Map();
  for (const r of st.savedRules || []) m.set(`rule:${r.kind}\u0000${r.text}`, r);
  for (const p of cleanPairs(st.accentPairs)) m.set(`pair:${p.name.toLowerCase()}`, p);
  for (const c of cleanCombos(st.mergeCombos)) m.set(`combo:${c.name.toLowerCase()}`, c);
  for (const p of cleanFindPresets(st.findPresets)) m.set(`fp:${p.name.toLowerCase()}`, p);
  for (const w of cleanWorkflows(st.workflows)) m.set(`wf:${w.name.toLowerCase()}`, w);
  for (const w of cleanWorkspaces(st.workspaces)) m.set(`ws:${w.name.toLowerCase()}`, w);
  for (const q of cleanQuickAdds(st.csvQuickAdds)) m.set(`qa:${q.name.toLowerCase()}`, q);
  for (const z of cleanPins(st.tzPins)) m.set(`tz:${z}`, z);
  for (const k of ["theme", "accent", "accent2"]) if (st[k]) m.set(`set:${k}`, st[k]);
  for (const k of ["showExamples", "bracketSteppers"]) if (cleanBool(st[k]) !== null) m.set(`set:${k}`, st[k]);
  for (const [t, v] of Object.entries(st.refOrder || {})) m.set(`ref:${t}`, v);
  return m;
}
// Keeps the order items first appeared in, so the saved list doesn't shuffle.
export function fromItems(m) {
  const st = { savedRules: [], theme: null, accent: null, accent2: null, accentPairs: [], mergeCombos: [], findPresets: [], workflows: [], csvQuickAdds: [], workspaces: [], tzPins: [], showExamples: null, bracketSteppers: null, refOrder: {} };
  for (const [k, v] of m) {
    if (k.startsWith("rule:")) st.savedRules.push(v);
    else if (k.startsWith("pair:")) st.accentPairs.push(v);
    else if (k.startsWith("combo:")) st.mergeCombos.push(v);
    else if (k.startsWith("fp:")) st.findPresets.push(v);
    else if (k.startsWith("wf:")) st.workflows.push(v);
    else if (k.startsWith("ws:")) st.workspaces.push(v);
    else if (k.startsWith("qa:")) st.csvQuickAdds.push(v);
    else if (k.startsWith("tz:")) st.tzPins.push(v);
    else if (k.startsWith("set:")) st[k.slice(4)] = v;
    else if (k.startsWith("ref:")) st.refOrder[k.slice(4)] = v;
  }
  return st;
}

// Three-way merge. loc/rem: Map key->value. base: { key: signature } from the last agreement.
export function mergeItems(loc, rem, base) {
  const fin = new Map(), nb = {}, c = { in: 0, out: 0, del: 0, gone: 0, conflicts: 0 };
  let toRemote = false, toLocal = false;
  const keys = [...new Set([...loc.keys(), ...rem.keys()])];
  for (const k of keys) {
    const has = (m) => m.has(k), L = loc.get(k), R = rem.get(k), ls = has(loc) ? sig(L) : null, rs = has(rem) ? sig(R) : null, b = base[k];
    let keep = null; // "L" | "R" | null (drop)
    if (ls !== null && rs !== null) {
      if (ls === rs) keep = "L";
      else if (b === undefined) { keep = "L"; c.conflicts++; toRemote = true; }
      else if (ls === b) { keep = "R"; c.in++; toLocal = true; }
      else if (rs === b) { keep = "L"; c.out++; toRemote = true; }
      else { keep = "L"; c.conflicts++; toRemote = true; }
    } else if (ls !== null) {
      if (b !== undefined && ls === b) { c.gone++; toLocal = true; }               // deleted in the folder: remove here
      else { keep = "L"; c.out++; toRemote = true; }                                // new or edited here
    } else {
      if (b !== undefined && rs === b) { c.del++; toRemote = true; }               // deleted here: remove from the folder
      else { keep = "R"; c.in++; toLocal = true; }                                  // new or edited in the folder
    }
    if (keep) { fin.set(k, keep === "L" ? L : R); nb[k] = sig(fin.get(k)); }
  }
  return { fin, base: nb, counts: c, toRemote, toLocal };
}

// ---- the folder layout ----
const APP = "iam-toolkit", FORMAT = 1;
const DIRS = { rule: "saved", pair: "accent-pairs", combo: "merge-csv-setups", fp: "find-and-replace", wf: "workflows", ws: "workspaces", qa: "csv-quick-adds" };
const typeOf = (k) => String(k).slice(0, String(k).indexOf(":"));
export const isOption = (k) => /^(set|tz|ref):/.test(k);
const fileId = (key) => sig(key).replace(/[^a-z0-9]/gi, "-");
const slug = (t) => String(t).replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40).trim() || "item";
const label = (key, v) => (key.startsWith("rule:") ? `${v.kind} - ${v.name || String(v.text).split("\n")[0]}` : (v && v.name) || key.slice(key.indexOf(":") + 1));
export const pathOf = (key, v) => `${DIRS[typeOf(key)]}/${slug(label(key, v))} [${fileId(key)}].json`;
const fileText = (key, value) => JSON.stringify({ app: APP, format: FORMAT, key, value }, null, 2);
const optionsText = (items) => JSON.stringify({ app: APP, format: FORMAT, items: Object.fromEntries(items) }, null, 2);

// files: [{ path, text }] read from the folder. Returns the items found, where each came from, and the files it couldn't use (left alone).
export function parseFolder(files) {
  const found = new Map(), paths = new Map(), bad = new Set();
  for (const f of files) {
    let j; try { j = JSON.parse(f.text); } catch { bad.add(f.path); continue; }
    if (!j || j.app !== APP || (Number.isInteger(j.format) && j.format > FORMAT)) { bad.add(f.path); continue; }
    if (f.path === OPTIONS) { if (j.items && typeof j.items === "object") for (const [k, v] of Object.entries(j.items)) if (isOption(k)) { found.set(k, v); paths.set(k, f.path); } continue; }
    if (typeof j.key !== "string" || j.value === undefined || !DIRS[typeOf(j.key)]) { bad.add(f.path); continue; }
    found.set(j.key, j.value); paths.set(j.key, f.path);
  }
  return { found, paths, bad };
}
// Runs what came from the folder through the same checks as an imported backup, so a hand-edited or damaged file can't put rubbish in the settings.
function validated(found, paths, bad) {
  const st = fromItems(found), p = parseBackup(buildBackup(st, ""));
  const ok = p.ok ? toItems({ savedRules: p.savedRules, ...p.settings }) : new Map();
  for (const k of found.keys()) if (!ok.has(k) && paths.has(k)) bad.add(paths.get(k));
  return ok;
}

const summary = (c) => {
  const n = (x, w) => `${x} ${w}${x === 1 ? "" : "s"}`;
  const bits = [];
  const into = c.in + c.gone, outo = c.out + c.del;
  if (into) bits.push(`${n(into, "change")} from the folder`);
  if (outo) bits.push(`${n(outo, "change")} to the folder`);
  if (c.conflicts) bits.push(`${n(c.conflicts, "item")} changed in both places, so this browser's version was kept`);
  return bits.length ? bits.join("; ") : "nothing to change";
};

// One sync. io = { list() -> [{path,text}], put(path, text), remove(path, toDeleted), readOld() -> text|null, archiveOld(text), getState(), setState(state), base, version }.
// Returns { ok, message, base, changed, wrote }.
export async function syncOnce(io) {
  const files = await io.list();
  let rem = new Map(), paths = new Map(), bad = new Set(), old = null;
  if (files.length) {
    const f = parseFolder(files); paths = f.paths; bad = f.bad;
    if (!f.found.size && bad.size) return { ok: false, message: `None of the ${bad.size} file${bad.size === 1 ? "" : "s"} in the sync folder could be read. They were left alone.` };
    rem = validated(f.found, paths, bad);
  } else {
    old = await io.readOld();
    if (old != null) {
      const p = parseBackup(old);
      if (!p.ok) return { ok: false, message: `The old sync file in the folder isn't readable (${p.error}). It was left alone.` };
      rem = toItems({ savedRules: p.savedRules, ...p.settings });
    }
  }
  const first = !files.length && old == null;
  const m = mergeItems(toItems(await io.getState()), rem, io.base || {});
  if (m.toLocal) await io.setState(fromItems(m.fin));
  // write only what differs
  let wrote = 0, skipped = 0;
  const put = async (path, text) => { if (bad.has(path)) { skipped++; return; } await io.put(path, text); wrote++; };
  for (const [k, v] of m.fin) {
    if (isOption(k)) continue;
    const p = pathOf(k, v), had = paths.get(k);
    if (old != null || !(rem.has(k) && sig(rem.get(k)) === sig(v)) || (had && had !== p)) { await put(p, fileText(k, v)); if (had && had !== p && !bad.has(had)) await io.remove(had, false); }
  }
  for (const [k] of rem) if (!isOption(k) && !m.fin.has(k) && paths.get(k) && !bad.has(paths.get(k))) { await io.remove(paths.get(k), true); wrote++; }
  const opts = (mp) => [...mp].filter(([k]) => isOption(k)), same = (x, y) => sig(x) === sig(y);   // the order is kept: the pinned time zones are in the order you chose
  const newOpts = opts(m.fin);
  if (!same(newOpts, opts(rem)) || (old != null && newOpts.length)) await put(OPTIONS, optionsText(newOpts));
  if (old != null) await io.archiveOld(old);
  const c = m.counts, extra = `${bad.size ? ` ${bad.size} file${bad.size === 1 ? "" : "s"} in the folder couldn't be read and ${bad.size === 1 ? "was" : "were"} left alone.` : ""}${skipped ? ` ${skipped} change${skipped === 1 ? " was" : "s were"} not written because a file is in the way.` : ""}`;
  const n = m.fin.size;
  return { ok: true, base: m.base, changed: m.toLocal, wrote: wrote > 0, counts: c,
    message: (first ? `Created the sync folder with ${n} item${n === 1 ? "" : "s"}.` : old != null ? `Moved the old sync file into separate files (${n} item${n === 1 ? "" : "s"}). The old file is now ${OLD_FILE}.` : `Up to date (${summary(c)}).`) + extra };
}
export { SYNC_FILE as FILE };
