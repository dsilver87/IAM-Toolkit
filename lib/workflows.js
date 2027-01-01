// Workflows: a saved pipeline of steps that turns pasted text into a result, for example
// "CSV column -> pull the ID out of the brackets -> remove duplicates -> SQL IN list".
// Pure functions, no DOM. Every step is built from the same functions the Lists and Merge CSV tools use.
import { parseCsv } from "./csv.js";
import { replaceLines, cleanPresetName } from "./findreplace.js";
import { LINE_TOOLS, splitItems, compareLists, sqlList } from "./lists.js";

export const MAX_WORKFLOWS = 30;
export const MAX_STEPS = 12;
const MAX_TEXT = 20000;   // the second list of a Compare step is saved with the workflow, so it is capped

export const SORTS = [["az", "A → Z"], ["za", "Z → A"], ["num", "Numeric"], ["len", "By length"], ["rev", "Reverse order"]];
export const CASES = [["lower", "lowercase"], ["upper", "UPPERCASE"], ["title", "Title Case"], ["sentence", "Sentence case"], ["snake", "snake_case"], ["kebab", "kebab-case"], ["camel", "camelCase"], ["pascal", "PascalCase"], ["upperSnake", "UPPER_SNAKE"]];
export const COMPARES = [["both", "In both lists"], ["onlyA", "Only in the input"], ["onlyB", "Only in this list"], ["union", "Everything, no duplicates"], ["either", "In one list but not both"]];
export const SEPARATORS = [["comma", "Comma", ","], ["semi", "Semicolon", ";"], ["tab", "Tab", "\t"], ["space", "Space", " "]];
export const CHUNKS = [0, 500, 1000];

// type -> { title, hint, make(): default config }
export const STEP_TYPES = {
  column: { title: "Pick CSV column", hint: "Reads the input as a CSV with a header row and takes one column", make: () => ({ type: "column", col: "" }) },
  split: { title: "Split on", hint: "Splits each item further, on commas, semicolons, tabs, spaces or your own separator", make: () => ({ type: "split", comma: true, semi: false, tab: false, space: false, other: "" }) },
  replace: { title: "Find and replace", hint: "Changes part of every item, for example taking the ID out of the brackets", make: () => ({ type: "replace", find: "", repl: "", regex: false, ic: false }) },
  clean: { title: "Clean up", hint: "Trim spaces, drop blank items, remove duplicates", make: () => ({ type: "clean", trim: true, blanks: true, dedupe: true, ic: true }) },
  sort: { title: "Sort", hint: "Put the items in order", make: () => ({ type: "sort", mode: "az" }) },
  case: { title: "Change case", hint: "lowercase, UPPERCASE, Title Case and identifier styles", make: () => ({ type: "case", mode: "lower" }) },
  compare: { title: "Compare with a list", hint: "Keep what is in both lists, only in one, or everything", make: () => ({ type: "compare", list: "", kind: "both", ic: true }) },
  sql: { title: "Format as SQL list", hint: "Quote the values and put them in brackets for an IN (...) clause. Always the last step", make: () => ({ type: "sql", quote: true, brackets: true, multiline: false, dedupe: true, chunk: 0 }) },
};
export const STEP_ORDER = ["column", "split", "replace", "clean", "sort", "case", "compare", "sql"];

const bool = (v, d) => (typeof v === "boolean" ? v : d);
const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
const oneOf = (v, list, d) => (list.includes(v) ? v : d);

// One step, cleaned to only the settings its type has. Returns null if it isn't a known step.
export function cleanStep(s) {
  if (!s || typeof s !== "object" || !STEP_TYPES[s.type]) return null;
  const d = STEP_TYPES[s.type].make();
  switch (s.type) {
    case "column": return { type: "column", col: str(s.col, 200) };
    case "split": return { type: "split", comma: bool(s.comma, d.comma), semi: bool(s.semi, d.semi), tab: bool(s.tab, d.tab), space: bool(s.space, d.space), other: str(s.other, 5) };
    case "replace": return { type: "replace", find: str(s.find, 500), repl: str(s.repl, 500), regex: s.regex === true, ic: s.ic === true };
    case "clean": return { type: "clean", trim: bool(s.trim, d.trim), blanks: bool(s.blanks, d.blanks), dedupe: bool(s.dedupe, d.dedupe), ic: bool(s.ic, d.ic) };
    case "sort": return { type: "sort", mode: oneOf(s.mode, SORTS.map((x) => x[0]), "az") };
    case "case": return { type: "case", mode: oneOf(s.mode, CASES.map((x) => x[0]), "lower") };
    case "compare": return { type: "compare", list: str(s.list, MAX_TEXT), kind: oneOf(s.kind, COMPARES.map((x) => x[0]), "both"), ic: bool(s.ic, d.ic) };
    case "sql": return { type: "sql", quote: bool(s.quote, d.quote), brackets: bool(s.brackets, d.brackets), multiline: bool(s.multiline, d.multiline), dedupe: bool(s.dedupe, d.dedupe), chunk: CHUNKS.includes(s.chunk) ? s.chunk : 0 };
  }
  return null;
}
export const cleanWorkflowName = cleanPresetName;
export function cleanWorkflow(w) {
  if (!w || typeof w !== "object") return null;
  const name = cleanWorkflowName(w.name);
  if (!name || !Array.isArray(w.steps)) return null;
  const steps = w.steps.map(cleanStep).filter(Boolean).slice(0, MAX_STEPS);
  return steps.length ? { name, steps } : null;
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
  { name: "CSV column → SQL IN list", steps: [
    { type: "column", col: "" },
    { type: "clean", trim: true, blanks: true, dedupe: true, ic: true },
    { type: "sql", quote: true, brackets: true, multiline: false, dedupe: true, chunk: 0 }] },
  { name: "Task user column → IDs for SQL", steps: [
    { type: "column", col: "" },
    { type: "replace", find: "^.*\\((.*)\\)\\s*$", repl: "$1", regex: true, ic: false },
    { type: "clean", trim: true, blanks: true, dedupe: true, ic: true },
    { type: "sql", quote: true, brackets: true, multiline: false, dedupe: true, chunk: 0 }] },
];

// ---- running ----
// The header row of pasted CSV text (empty if there isn't one).
export function csvHeaders(text) {
  const t = String(text ?? "");
  if (!t.trim()) return [];
  const rows = parseCsv(t);
  return rows.length ? rows[0].map((c) => String(c ?? "").trim()) : [];
}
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
      const t = lineText(items), f = { az: LINE_TOOLS.sortAsc, za: LINE_TOOLS.sortDesc, num: LINE_TOOLS.sortNum, len: LINE_TOOLS.sortLen, rev: LINE_TOOLS.reverse }[step.mode] || LINE_TOOLS.sortAsc;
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
    if (asText) { fail(i, s.type, "Nothing can come after Format as SQL list. Move it to the end."); break; }
    if (s.type === "column") {
      if (items !== null) { fail(i, s.type, "Pick CSV column works on the pasted input, so it has to be the first step."); break; }
      const rows = parseCsv(String(input ?? ""));
      if (!rows.length) { stages.push({ type: s.type, count: 0, note: "Paste a CSV with a header row." }); items = []; continue; }
      const head = rows[0].map((c) => String(c ?? "").trim());
      if (!s.col) { stages.push({ type: s.type, count: 0, note: "Pick a column." }); items = []; continue; }
      const k = head.findIndex((c) => c.toLowerCase() === s.col.toLowerCase());
      if (k < 0) { fail(i, s.type, `The pasted CSV has no column called "${s.col}". Pick one of: ${head.filter(Boolean).slice(0, 8).join(", ") || "(no headers)"}.`); break; }
      items = rows.slice(1).map((r) => oneLine(r[k])).filter((v) => v.trim() !== "");
      stages.push({ type: s.type, count: items.length, sample: items.length ? [null, items[0]] : null });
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

export { plural };
