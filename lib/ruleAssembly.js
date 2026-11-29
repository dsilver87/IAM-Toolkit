// needsWrap(row) decides whether a row's own condition gets its own paren pair
// (default: always — Entra). Saviynt only wraps `isupdated`.
export function assembleWithGroups(rows, buildCond, needsWrap = () => true) {
  return rows.map((r, i) => {
    const raw = buildCond(r);
    const cond = needsWrap(r) ? `(${raw})` : raw;
    const opens = "(".repeat(r.groupOpen || 0);
    const closes = ")".repeat(r.groupClose || 0);
    const piece = `${opens}${cond}${closes}`;
    return i === 0 ? piece : `${r.joiner} ${piece}`;
  }).join(" ");
}

export function bracketsBalanced(rows) {
  const opens = rows.reduce((s, r) => s + (r.groupOpen || 0), 0);
  const closes = rows.reduce((s, r) => s + (r.groupClose || 0), 0);
  return opens === closes;
}

export function parseAssembledConditions(text, joinerRe, atomRe, implicitWrap = () => 1) {
  // Find each condition by matching its FULL shape (attribute + operator +
  // value, including any parens that belong to the condition itself, like
  // an `in (...)` list or a `date(...)` call) — not by assuming every
  // condition is individually wrapped in its own redundant parens. Real
  // hand-written rules often only wrap what they need to: e.g.
  // "(a.x isupdated) AND a.y = 'z' AND a.w not in ('p','q')" — only the
  // first condition here has its own wrapping parens.
  const re = new RegExp(atomRe.source, atomRe.flags.includes("g") ? atomRe.flags : atomRe.flags + "g");
  const matches = [...text.matchAll(re)];
  if (matches.length === 0) throw new Error("No parseable conditions found — expected something like a.attr = 'value', optionally wrapped in parentheses.");

  const results = [];
  let prevEnd = 0;
  matches.forEach((m, i) => {
    const start = m.index;
    const end = start + m[0].length;
    let rawOpen = 0, p = start - 1;
    while (p >= 0 && text[p] === "(") { rawOpen++; p--; }
    let rawClose = 0, q = end;
    while (q < text.length && text[q] === ")") { rawClose++; q++; }
    // assembleWithGroups always wraps every row's own condition in exactly
    // one paren pair — so one "raw" paren on each side is that implicit
    // wrap, not an extra grouping paren. Only counts beyond that are real
    // grouping. Clamp at 0 for bare (unwrapped) conditions.
    // implicitWrap(conditionText) = how many of those parens are the condition's own wrap.
    const wrap = implicitWrap(m[0]);
    const groupOpen = Math.max(0, rawOpen - wrap);
    const groupClose = Math.max(0, rawClose - wrap);

    let joiner = null;
    if (i > 0) {
      const between = text.slice(prevEnd, start - rawOpen);
      const jm = between.match(joinerRe);
      joiner = jm ? jm[0] : null;
    }
    results.push({ conditionText: m[0], groupOpen, groupClose, joiner });
    prevEnd = q;
  });
  return results;
}

