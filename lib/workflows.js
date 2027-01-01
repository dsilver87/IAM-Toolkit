// Workflows: a saved pipeline of steps that turns pasted text into a result, for example
// "CSV column -> pull the ID out of the brackets -> remove duplicates -> SQL IN list".
// Pure functions, no DOM. Every step is built from the same functions the Lists and Merge CSV tools use.
import { parseCsv } from "./csv.js";
import { replaceLines, cleanPresetName } from "./findreplace.js";
import { LINE_TOOLS, splitItems, compareLists, sqlList } from "./lists.js";

export const MAX_WORKFLOWS = 30;
export const MAX_STEPS = 12;
const MAX_TEXT = 20000;   // the second list of a Compare step is saved with the workflow, so it is capped

export const SORTS = [["az", "A → Z"], ["za", "Z → A"], ["num", "Numeric, low to high"], ["numdesc", "Numeric, high to low"], ["len", "By length"], ["rev", "Reverse order"]];
export const CASES = [["lower", "lowercase"], ["upper", "UPPERCASE"], ["title", "Title Case"], ["sentence", "Sentence case"], ["snake", "snake_case"], ["kebab", "kebab-case"], ["camel", "camelCase"], ["pascal", "PascalCase"], ["upperSnake", "UPPER_SNAKE"]];
export const COMPARES = [["both", "In both lists"], ["onlyA", "Only in the input"], ["onlyB", "Only in this list"], ["union", "Everything, no duplicates"], ["either", "In one list but not both"]];
export const SEPARATORS = [["comma", "Comma", ","], ["semi", "Semicolon", ";"], ["tab", "Tab", "\t"], ["space", "Space", " "]];
export const CHUNKS = [0, 500, 1000];
export const EXTRACTS = [["email", "Email addresses"], ["guid", "GUIDs"], ["number", "Numbers"], ["custom", "My own pattern"]];
export const FORMATS = [["powershell", "PowerShell array"], ["json", "JSON array"], ["kql", "KQL list"], ["custom", "Custom"]];
const EXTRACT_RE = { email: /[A-Za-z0-9._%+\-']+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g, guid: /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, number: /\d+/g };
export const FINAL_TYPES = ["sql", "format"];   // these turn the list into text, so only one of them, and it goes last

// type -> { title, hint, make(): default config }
export const STEP_TYPES = {
  column: { title: "Pick CSV column", hint: "Reads the input as a CSV and takes one column. A plain list with no headings works too.", make: () => ({ type: "column", col: "", header: "auto" }) },
  split: { title: "Split on", hint: "Splits each item further, on commas, semicolons, tabs, spaces or your own separator", make: () => ({ type: "split", comma: true, semi: false, tab: false, space: false, other: "" }) },
  replace: { title: "Find and replace", hint: "Changes part of every item, for example taking the ID out of the brackets", make: () => ({ type: "replace", find: "", repl: "", regex: false, ic: false }) },
  clean: { title: "Clean up", hint: "Trim spaces, drop blank items, remove duplicates", make: () => ({ type: "clean", trim: true, blanks: true, dedupe: true, ic: true }) },
  sort: { title: "Sort", hint: "Put the items in order", make: () => ({ type: "sort", mode: "az" }) },
  case: { title: "Change case", hint: "lowercase, UPPERCASE, Title Case and identifier styles", make: () => ({ type: "case", mode: "lower" }) },
  compare: { title: "Compare with a list", hint: "Keep what is in both lists, only in one, or everything", make: () => ({ type: "compare", list: "", kind: "both", ic: true }) },
  extract: { title: "Extract matches", hint: "Keeps only the parts of each item that match, such as email addresses, GUIDs or your own pattern", make: () => ({ type: "extract", kind: "email", pattern: "", ic: false }) },
  affix: { title: "Add text before or after", hint: "Adds the same text to the start or end of every item, for example an email domain", make: () => ({ type: "affix", prefix: "", suffix: "" }) },
  sql: { title: "Format as SQL list", hint: "Quote the values and put them in brackets for an IN (...) clause. Always the last step", make: () => ({ type: "sql", quote: true, brackets: true, multiline: false, dedupe: true, chunk: 0 }) },
  format: { title: "Format for PowerShell, JSON or KQL", hint: "Turns the items into an array or list to paste into a script or query, or a layout of your own. Always the last step", make: () => ({ type: "format", kind: "powershell", before: "", sep: ",", after: "", quote: "'", multiline: false, dedupe: true }) },
};
export const STEP_ORDER = ["column", "split", "extract", "replace", "affix", "clean", "sort", "case", "compare", "sql", "format"];

const bool = (v, d) => (typeof v === "boolean" ? v : d);
const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
const oneOf = (v, list, d) => (list.includes(v) ? v : d);

// One step, cleaned to only the settings its type has. Returns null if it isn't a known step.
export function cleanStep(s) {
  if (!s || typeof s !== "object" || !STEP_TYPES[s.type]) return null;
  const d = STEP_TYPES[s.type].make();
  switch (s.type) {
    case "column": return { type: "column", col: str(s.col, 200), header: oneOf(s.header, ["auto", "yes", "no"], "auto") };
    case "split": return { type: "split", comma: bool(s.comma, d.comma), semi: bool(s.semi, d.semi), tab: bool(s.tab, d.tab), space: bool(s.space, d.space), other: str(s.other, 5) };
    case "replace": return { type: "replace", find: str(s.find, 500), repl: str(s.repl, 500), regex: s.regex === true, ic: s.ic === true };
    case "clean": return { type: "clean", trim: bool(s.trim, d.trim), blanks: bool(s.blanks, d.blanks), dedupe: bool(s.dedupe, d.dedupe), ic: bool(s.ic, d.ic) };
    case "sort": return { type: "sort", mode: oneOf(s.mode, SORTS.map((x) => x[0]), "az") };
    case "case": return { type: "case", mode: oneOf(s.mode, CASES.map((x) => x[0]), "lower") };
    case "compare": return { type: "compare", list: str(s.list, MAX_TEXT), kind: oneOf(s.kind, COMPARES.map((x) => x[0]), "both"), ic: bool(s.ic, d.ic) };
    case "extract": return { type: "extract", kind: oneOf(s.kind, EXTRACTS.map((x) => x[0]), "email"), pattern: str(s.pattern, 500), ic: s.ic === true };
    case "affix": return { type: "affix", prefix: str(s.prefix, 200), suffix: str(s.suffix, 200) };
    case "format": return { type: "format", kind: oneOf(s.kind, FORMATS.map((x) => x[0]), "powershell"), before: str(s.before, 200), sep: typeof s.sep === "string" ? s.sep.slice(0, 20) : ",", after: str(s.after, 200), quote: str(s.quote, 3), multiline: s.multiline === true, dedupe: bool(s.dedupe, d.dedupe) };
    case "sql": return { type: "sql", quote: bool(s.quote, d.quote), brackets: bool(s.brackets, d.brackets), multiline: bool(s.multiline, d.multiline), dedupe: bool(s.dedupe, d.dedupe), chunk: CHUNKS.includes(s.chunk) ? s.chunk : 0 };
  }
  return null;
}
export const cleanWorkflowName = cleanPresetName;
export const MAX_DESCRIPTION = 300;
export const cleanDescription = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, MAX_DESCRIPTION);
export function cleanWorkflow(w) {
  if (!w || typeof w !== "object") return null;
  const name = cleanWorkflowName(w.name);
  if (!name || !Array.isArray(w.steps)) return null;
  const steps = w.steps.map(cleanStep).filter(Boolean).slice(0, MAX_STEPS);
  const description = cleanDescription(w.description);
  return steps.length ? { name, ...(description ? { description } : {}), steps } : null;
}
export function cleanWorkflows(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const w of list) { const c = cleanWorkflow(w); if (!c || seen.has(c.name.toLowerCase())) continue; seen.add(c.name.toLowerCase()); out.push(c); if (out.length >= MAX_WORKFLOWS) break; }
  return out;
}
// Add incoming workflows whose name isn't already used, up to the limit.
export function mergeWorkflows(existing, incoming) {
  const out = cleanWorkflows(existing); let added = 0;
  for (const w of cleanWorkflows(incoming)) { if (out.length >= MAX_WORKFLOWS) break; if (!out.some((x) => x.name.toLowerCase() === w.name.toLowerCase())) { out.push(w); added++; } }
  return { list: out, added };
}

// What a new install starts with. They are ordinary workflows: change, rename or delete them.
export const STARTER_WORKFLOWS = [
  { name: "CSV column → SQL IN list", description: "Takes one column from a pasted CSV and turns it into a SQL IN list.", steps: [
    { type: "column", col: "", header: "auto" },
    { type: "clean", trim: true, blanks: true, dedupe: true, ic: true },
    { type: "sql", quote: true, brackets: true, multiline: false, dedupe: true, chunk: 0 }] },
  { name: "Task user column → IDs for SQL", description: "Takes the user column of a task export, keeps the ID inside the brackets, and turns the IDs into a SQL IN list.", steps: [
    { type: "column", col: "", header: "auto" },
    { type: "replace", find: "^.*\\((.*)\\)\\s*$", repl: "$1", regex: true, ic: false },
    { type: "clean", trim: true, blanks: true, dedupe: true, ic: true },
    { type: "sql", quote: true, brackets: true, multiline: false, dedupe: true, chunk: 0 }] },
];

// ---- running ----
// The header row of pasted CSV text (empty if there isn't one).
// Split pasted text into column names and data rows. mode "yes" treats the first row as headings, "no" treats
// every row as data (columns are then "Column 1", "Column 2"…). "auto" treats the first row as headings when there is
// more than one column, or when it contains the chosen column name, so a plain list of values keeps its first value.
export function csvTable(text, mode = "auto", col = "") {
  const rows = String(text ?? "").trim() ? parseCsv(String(text)) : [];
  if (!rows.length) return { head: [], data: [], header: true };
  const first = rows[0].map((c) => String(c ?? "").trim());
  const header = mode === "yes" ? true : mode === "no" ? false : first.length > 1 || (!!col && first.some((c) => c.toLowerCase() === col.toLowerCase()));
  return { head: header ? first : first.map((_, i) => `Column ${i + 1}`), data: header ? rows.slice(1) : rows, header };
}
export const csvHeaders = (text, mode = "auto", col = "") => csvTable(text, mode, col).head;
const oneLine = (v) => String(v ?? "").replace(/\s*\r?\n\s*/g, " ");
const lineText = (items) => items.join("\n");
const textItems = (t) => (t === "" ? [] : t.split("\n"));
const fmt = (n) => n.toLocaleString("en-AU");
const plural = (n, one, many = one + "s") => `${fmt(n)} ${n === 1 ? one : many}`;

// First item that changed, as [before, after], when the step kept the items one for one. Otherwise [null, first item].
function sampleOf(before, after) {
  if (before.length === after.length) { for (let i = 0; i < after.length; i++) if (before[i] !== after[i]) return [before[i], after[i]]; return null; }
  return after.length ? [null, after[0]] : null;
}

// Apply one step to a list of items. Returns { items } or { text } (the SQL step) or { error }.
export function runStep(step, items) {
  switch (step.type) {
    case "split": {
      const on = [...SEPARATORS.filter(([k]) => step[k]).map(([, , c]) => c), ...(step.other ? [step.other] : [])];
      if (!on.length) return { items };
      return { items: items.flatMap((it) => splitItems(it, { splitOn: on })) };
    }
    case "replace": {
      if (!step.find) return { items, note: "Type what to find." };
      let err = null;
      const out = items.map((it) => { const r = replaceLines(it, { find: step.find, repl: step.repl, regex: step.regex, ignoreCase: step.ic }); if (r.error) err = r.error; return r.text; });
      return err ? { error: err } : { items: out };
    }
    case "clean": {
      let out = items;
      if (step.trim) out = out.map((x) => x.trim());
      if (step.blanks) out = out.filter((x) => x.trim() !== "");
      if (step.dedupe) out = textItems(LINE_TOOLS.dedupe(lineText(out), { ignoreCase: step.ic }));
      return { items: out };
    }
    case "sort": {
      const t = lineText(items), f = { az: LINE_TOOLS.sortAsc, za: LINE_TOOLS.sortDesc, num: LINE_TOOLS.sortNum, numdesc: LINE_TOOLS.sortNumDesc, len: LINE_TOOLS.sortLen, rev: LINE_TOOLS.reverse }[step.mode] || LINE_TOOLS.sortAsc;
      return { items: textItems(f(t)) };
    }
    case "case": {
      const f = LINE_TOOLS[step.mode] || LINE_TOOLS.lower;
      return { items: textItems(f(lineText(items))) };
    }
    case "compare": {
      if (!String(step.list).trim()) return { items, note: "Paste the list to compare with." };
      const r = compareLists(lineText(items), step.list, { ignoreCase: step.ic });
      return { items: r[step.kind] || r.both };
    }
    case "extract": {
      let re;
      if (step.kind === "custom") {
        if (!step.pattern) return { items, note: "Type the pattern to look for." };
        try { re = new RegExp(step.pattern, "g" + (step.ic ? "i" : "")); } catch (e) { return { error: `That isn't a valid pattern: ${String(e.message).replace(/^Invalid regular expression: /, "").replace(/^\/.*\/[a-z]*: /, "")}` }; }
      } else re = new RegExp(EXTRACT_RE[step.kind].source, EXTRACT_RE[step.kind].flags);
      // If the pattern has a (group), keep the group; otherwise keep the whole match.
      return { items: items.flatMap((it) => [...it.matchAll(re)].map((m) => (m[1] !== undefined ? m[1] : m[0])).filter((v) => v !== "")) };
    }
    case "affix": return { items: items.map((x) => (x.trim() === "" ? x : step.prefix + x + step.suffix)) };
    case "format": {
      let list = items.map((x) => x.trim()).filter((x) => x !== "");
      if (step.dedupe) list = textItems(LINE_TOOLS.dedupe(lineText(list), { ignoreCase: true }));
      const wrap = (q, esc) => (v) => q + esc(v) + q;
      let out;
      if (step.kind === "powershell") out = `@(${list.map(wrap("'", (v) => v.replace(/'/g, "''"))).join(step.multiline ? ",\n  " : ", ")})`;
      else if (step.kind === "json") out = JSON.stringify(list, null, step.multiline ? 2 : 0).replace(/,(?=")/g, step.multiline ? "," : ", ");
      else if (step.kind === "kql") out = `(${list.map(wrap('"', (v) => v.replace(/\\/g, "\\\\").replace(/"/g, '\\"'))).join(step.multiline ? ",\n  " : ", ")})`;
      else { const q = step.quote; out = step.before + list.map((v) => q + (q ? v.split(q).join(q + q) : v) + q).join(step.sep + (step.multiline ? "\n" : "")) + step.after; }
      return { text: list.length ? out : "", count: list.length };
    }
    case "sql": {
      const r = sqlList(items, { quote: step.quote, brackets: step.brackets, multiline: step.multiline, dedupe: step.dedupe, ignoreCase: true, chunk: step.chunk });
      return { text: r.text, count: r.count };
    }
  }
  return { error: "Unknown step." };
}

// Run a whole workflow on the input text.
// Returns { stages: [{ type, count, sample, note?, error? }], result: text, count, error?, failedAt? }.
// Steps stop at the first error; the result is whatever the last good step produced.
export function runWorkflow(steps, input) {
  const stages = [];
  let items = null, text = "", asText = false, failedAt = null, sqlCount = 0;
  const lineItems = () => (items === null ? splitItems(input).map(oneLine) : items);
  const fail = (i, type, error) => { stages.push({ type, error }); failedAt = i; };
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (asText) { fail(i, s.type, "Nothing can come after the last format step. Move it to the end."); break; }
    if (s.type === "column") {
      if (items !== null) { fail(i, s.type, "Pick CSV column works on the pasted input, so it has to be the first step."); break; }
      const tbl = csvTable(input, s.header, s.col), head = tbl.head;
      if (!head.length) { stages.push({ type: s.type, count: 0, note: "Paste a CSV or a list." }); items = []; continue; }
      if (!s.col) { stages.push({ type: s.type, count: 0, note: "Pick a column." }); items = []; continue; }
      const k = head.findIndex((c) => c.toLowerCase() === s.col.toLowerCase());
      if (k < 0) { fail(i, s.type, `The pasted CSV has no column called "${s.col}". Pick one of: ${head.filter(Boolean).slice(0, 8).join(", ") || "(no headers)"}.`); break; }
      items = tbl.data.map((r) => oneLine(r[k])).filter((v) => v.trim() !== "");
      stages.push({ type: s.type, count: items.length, sample: items.length ? [null, items[0]] : null, ...(tbl.header ? {} : { noHeader: true }) });
      continue;
    }
    const before = lineItems();
    const r = runStep(s, before);
    if (r.error) { fail(i, s.type, r.error); break; }
    if (r.text !== undefined) { asText = true; text = r.text; sqlCount = r.count; stages.push({ type: s.type, count: r.count, sample: r.text ? [null, r.text.split("\n")[0].slice(0, 80)] : null }); items = before; continue; }
    items = r.items;
    stages.push({ type: s.type, count: items.length, sample: sampleOf(before, items), ...(r.note ? { note: r.note } : {}) });
  }
  const list = lineItems();
  return { stages, result: asText ? text : lineText(list), count: asText ? sqlCount : list.length, failedAt, error: failedAt !== null ? stages[stages.length - 1].error : null, asSql: asText };
}

// Import from a file. A name that is already used gets " (2)", " (3)" and so on, and the description notes the import date.
// A workflow identical to one you already have is skipped, so importing the same file twice doesn't pile up copies.
// Returns { list, added, renamed, same, overLimit }.
export function importWorkflows(existing, incoming, date) {
  const list = cleanWorkflows(existing);
  const stepsKey = (w) => JSON.stringify(w.steps), esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let added = 0, renamed = 0, same = 0, overLimit = 0;
  for (const w of cleanWorkflows(incoming)) {
    const re = new RegExp(`^${esc(w.name)}( \\(\\d+\\))?$`, "i");
    if (list.some((x) => re.test(x.name) && stepsKey(x) === stepsKey(w))) { same++; continue; }
    if (list.length >= MAX_WORKFLOWS) { overLimit++; continue; }
    let name = w.name;
    if (list.some((x) => x.name.toLowerCase() === name.toLowerCase())) {
      for (let n = 2; ; n++) { const tail = ` (${n})`; name = w.name.slice(0, 40 - tail.length).trimEnd() + tail; if (!list.some((x) => x.name.toLowerCase() === name.toLowerCase())) break; }
      renamed++;
    }
    const note = date ? `Imported ${date}` : "", keep = cleanDescription(w.description).slice(0, MAX_DESCRIPTION - note.length - 3).trimEnd();
    const description = cleanDescription([keep, note].filter(Boolean).join(" · "));
    list.push({ name, ...(description ? { description } : {}), steps: w.steps });
    added++;
  }
  return { list, added, renamed, same, overLimit };
}

// ---- export and import as a file ----
export const FILE_KIND = "iam-toolkit-workflows";
export function buildWorkflowsFile(list) {
  return JSON.stringify({ app: "iam-toolkit", kind: FILE_KIND, version: 1, workflows: cleanWorkflows(list) }, null, 2) + "\n";
}
// Accepts a workflows file, a whole backup file, or a bare list. Returns { ok, list } or { ok: false, error }.
export function parseWorkflowsFile(text) {
  let j;
  try { j = JSON.parse(String(text ?? "").replace(/^\uFEFF/, "")); } catch { return { ok: false, error: "That isn't a JSON file." }; }
  const raw = Array.isArray(j) ? j : j && Array.isArray(j.workflows) ? j.workflows : j && j.settings && Array.isArray(j.settings.workflows) ? j.settings.workflows : null;
  if (!raw) return { ok: false, error: "That file has no workflows in it." };
  const list = cleanWorkflows(raw);
  return list.length ? { ok: true, list, skipped: raw.length - list.length } : { ok: false, error: "None of the workflows in that file could be used." };
}

export { plural };
