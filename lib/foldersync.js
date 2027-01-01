// Settings sync folder: keeps saved items and settings in one JSON file (the same format as Export backup) in a folder
// you choose, so a reinstall or another computer can pick them up. Pure logic, no browser APIs, so it can be tested.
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
const sig = (v) => { const s = JSON.stringify(v); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return `${(h >>> 0).toString(36)}:${s.length}`; };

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

const summary = (c) => {
  const n = (x, w) => `${x} ${w}${x === 1 ? "" : "s"}`;
  const bits = [];
  const into = c.in + c.gone, outo = c.out + c.del;
  if (into) bits.push(`${n(into, "change")} from the folder`);
  if (outo) bits.push(`${n(outo, "change")} to the folder`);
  if (c.conflicts) bits.push(`${n(c.conflicts, "item")} changed in both places, so this browser's version was kept`);
  return bits.length ? bits.join("; ") : "nothing to change";
};

// One sync. io = { read() -> text|null, write(text, previousText|null), getState() -> state, setState(state), base, version }. Returns { ok, message, base, changed }.
export async function syncOnce(io) {
  const text = await io.read();
  let rem = new Map();
  if (text != null) {
    const p = parseBackup(text);
    if (!p.ok) return { ok: false, message: `The sync file in the folder isn't readable (${p.error}). It was left alone.` };
    rem = toItems({ savedRules: p.savedRules, ...p.settings });
  }
  const loc = toItems(await io.getState());
  const first = text == null;
  const m = mergeItems(loc, rem, io.base || {});
  const st = fromItems(m.fin);
  if (m.toLocal) await io.setState(st);
  if (m.toRemote || first) await io.write(buildBackup(st, io.version || ""), text);   // text = what was there, kept as a .previous copy
  const c = m.counts;
  return { ok: true, base: m.base, changed: m.toLocal, wrote: m.toRemote || first, counts: c, message: first ? `Created the sync file with ${m.fin.size} item${m.fin.size === 1 ? "" : "s"}.` : `Up to date (${summary(c)}).` };
}
export { SYNC_FILE as FILE };
