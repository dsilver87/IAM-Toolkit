// Efficiency tips for Entra dynamic membership rules, from Microsoft's "Create simpler, more efficient rules for
// dynamic membership groups" page. Pure functions over builder rows. A tip may carry fix(rows) -> new rows; fixes
// are only offered when they cannot change which users the rule selects.
import { entraAttrType } from "./entraRule.js";

const lc = (v) => String(v ?? "").trim().toLowerCase();
const isPlain = (r) => entraAttrType(r.attr) === "string" && !r.negate && r.valueType === "string" && lc(r.value) !== "";
const sameAttr = (a, b) => lc(a.attr) === lc(b.attr);

// A regex that is only a literal (optionally anchored, optionally with .* at the ends) maps onto a cheaper operator.
// Returns { op, value, note? } or null. Matching is case-insensitive in Entra, so literals keep their case as typed.
export function simplifyRegex(pattern, negated = false) {
  let p = String(pattern ?? ""), startAnch = false, endAnch = false, leadAny = false, trailAny = false;
  if (p.startsWith("^")) { startAnch = true; p = p.slice(1); }
  if (p.endsWith("$") && !p.endsWith("\\$")) { endAnch = true; p = p.slice(0, -1); }
  if (p.startsWith(".*")) { leadAny = true; p = p.slice(2); }
  if (p.endsWith(".*") && !p.endsWith("\\.*")) { trailAny = true; p = p.slice(0, -2); }
  if (!p) return null;
  let literal = "", dotNote = false;
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === "\\") { const n = p[i + 1]; if (n && /[.\-@/_:]/.test(n)) { literal += n; i++; continue; } return null; }
    if (/[\[\](){}|*+?^$]/.test(c)) return null;
    if (c === ".") dotNote = true;
    literal += c;
  }
  const startFixed = startAnch && !leadAny, endFixed = endAnch && !trailAny;
  const kind = startFixed && endFixed ? "eq" : startFixed ? "startsWith" : endFixed ? "endsWith" : "contains";
  const op = negated ? { eq: "ne", startsWith: "notStartsWith", endsWith: "notEndsWith", contains: "notContains" }[kind] : kind;
  return { op, value: literal, note: dotNote ? "an unescaped . in the pattern matches any character; the rewrite treats it as a literal dot" : "" };
}

// Does the set of values matched by a include everything matched by b? (same attribute, plain string rows)
export function covers(a, b) {
  const x = lc(a.value), y = lc(b.value);
  if (a.op === "eq") return b.op === "eq" && x === y;
  if (a.op === "startsWith") return (b.op === "eq" || b.op === "startsWith") && y.startsWith(x);
  if (a.op === "endsWith") return (b.op === "eq" || b.op === "endsWith") && y.endsWith(x);
  if (a.op === "contains") return ["eq", "startsWith", "endsWith", "contains"].includes(b.op) && y.includes(x);
  return false;
}

const label = (r) => `${r.attr} ${{ eq: "-eq", ne: "-ne", startsWith: "-startsWith", endsWith: "-endsWith", contains: "-contains" }[r.op] ?? "-" + r.op} "${r.value}"`;
const orSafe = (rows, i, j) => (rows[i].groupOpen > 0 && rows[j].groupClose > 0) || ((i === 0 || rows[i].joiner === "-or") && (j === rows.length - 1 || rows[j + 1].joiner === "-or"));

export function entraTips(rows) {
  const tips = [], n = rows.length;

  // 1. -match / -notMatch
  for (const r of rows) {
    if (entraAttrType(r.attr) !== "string" || !["match", "notMatch"].includes(r.op) || r.valueType !== "string") continue;
    const s = simplifyRegex(r.value, r.op === "notMatch");
    const opSym = { eq: "-eq", ne: "-ne", startsWith: "-startsWith", notStartsWith: "-notStartsWith", endsWith: "-endsWith", notEndsWith: "-notEndsWith", contains: "-contains", notContains: "-notContains" };
    if (s) {
      const id = r.id;
      tips.push({ text: `${r.attr} ${r.op === "match" ? "-match" : "-notMatch"} "${r.value}" can be written ${opSym[s.op]} "${s.value}", which Microsoft says is cheaper than -match.${s.note ? ` Note: ${s.note}.` : ""}`,
        fixLabel: "Rewrite", fix: (cur) => cur.map((x) => (x.id === id ? { ...x, op: s.op, value: s.value, valueType: "string" } : x)) });
    } else tips.push({ text: `${r.attr} ${r.op === "match" ? "-match" : "-notMatch"} is slower than -eq, -startsWith or -endsWith. Microsoft recommends keeping it to cases that really need a regex.` });
  }

  // 2. -contains / -notContains
  const contains = rows.filter((r) => entraAttrType(r.attr) === "string" && ["contains", "notContains"].includes(r.op));
  if (contains.length) tips.push({ text: `${[...new Set(contains.map((r) => r.attr))].join(", ")} uses -contains. Microsoft says it can slow processing, especially in tenants with many dynamic groups — if the text is always at the start or end of the value, use -startsWith / -endsWith, or -eq if you know the full value.` });

  // 3a. a run of -eq joined by -or on the same attribute  ->  -in
  for (let i = 0; i < n; i++) {
    if (!(isPlain(rows[i]) && rows[i].op === "eq")) continue;
    let j = i;
    while (j + 1 < n && isPlain(rows[j + 1]) && rows[j + 1].op === "eq" && sameAttr(rows[i], rows[j + 1]) && rows[j + 1].joiner === "-or" && rows[j].groupClose === 0 && rows[j + 1].groupOpen === 0) j++;
    if (j > i) {
      const run = rows.slice(i, j + 1), vals = [...new Map(run.map((r) => [lc(r.value), r.value.trim()])).values()];
      if (vals.length < 2) { i = j; continue; } // identical values: the redundancy tip handles it
      const ids = run.map((r) => r.id), safe = orSafe(rows, i, j) && !vals.some((v) => v.includes(","));
      tips.push({ text: `${run.length} conditions on ${rows[i].attr} -eq joined by -or can be one -in list. Microsoft recommends this: a single criterion is easier to evaluate.${safe ? "" : " (Combine them by hand — they sit next to -and conditions, so merging here could change the logic.)"}`,
        ...(safe ? { fixLabel: "Combine", fix: (cur) => mergeRun(cur, ids, "in", vals) } : {}) });
    }
    i = j;
  }
  // 3b. a run of -ne joined by -and on the same attribute  ->  -notIn
  for (let i = 0; i < n; i++) {
    if (!(isPlain(rows[i]) && rows[i].op === "ne")) continue;
    let j = i;
    while (j + 1 < n && isPlain(rows[j + 1]) && rows[j + 1].op === "ne" && sameAttr(rows[i], rows[j + 1]) && rows[j + 1].joiner === "-and" && rows[j].groupClose === 0 && rows[j + 1].groupOpen === 0) j++;
    if (j > i) {
      const run = rows.slice(i, j + 1), vals = [...new Map(run.map((r) => [lc(r.value), r.value.trim()])).values()];
      if (vals.length < 2) { i = j; continue; }
      const ids = run.map((r) => r.id), ok = !vals.some((v) => v.includes(","));
      tips.push({ text: `${run.length} conditions on ${rows[i].attr} -ne joined by -and can be one -notIn list, which Microsoft says is easier to understand and evaluate.`,
        ...(ok ? { fixLabel: "Combine", fix: (cur) => mergeRun(cur, ids, "notIn", vals) } : {}) });
    }
    i = j;
  }

  // 4. redundant neighbouring conditions
  for (let i = 0; i + 1 < n; i++) {
    const a = rows[i], b = rows[i + 1];
    if (!(isPlain(a) && isPlain(b) && sameAttr(a, b)) || a.groupClose > 0 || b.groupOpen > 0) continue;
    const ca = covers(a, b), cb = covers(b, a);
    if (!ca && !cb) continue;
    let drop, why;
    if (b.joiner === "-or") {
      if (!orSafe(rows, i, i + 1)) continue;
      drop = ca ? b : a; why = `${label(ca ? b : a)} is already included by ${label(ca ? a : b)}`;
    } else if (b.joiner === "-and") {
      drop = ca ? a : b; why = `${label(ca ? a : b)} adds nothing — ${label(ca ? b : a)} already implies it`;
    } else continue;
    const dropId = drop.id, clean = drop.groupOpen === 0 && drop.groupClose === 0;
    tips.push({ text: `Redundant: ${why}. Microsoft recommends removing overlapping criteria.`, ...(clean ? { fixLabel: "Remove", fix: (cur) => cur.filter((x) => x.id !== dropId) } : {}) });
  }
  return tips;
}

// Replace the rows in `ids` (adjacent, in order) with a single list row, keeping the first row's joiner and the run's outer brackets.
function mergeRun(cur, ids, op, vals) {
  const i = cur.findIndex((x) => x.id === ids[0]), j = cur.findIndex((x) => x.id === ids[ids.length - 1]);
  if (i < 0 || j < i || j - i + 1 !== ids.length) return cur;
  const merged = { ...cur[i], op, value: vals.join(","), valueType: "string", groupOpen: cur[i].groupOpen, groupClose: cur[j].groupClose };
  return [...cur.slice(0, i), merged, ...cur.slice(j + 1)];
}
