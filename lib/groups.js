// Bracket grouping for the rule builders. Each row stores how many "(" open before it and ")" close after it
// (groupOpen / groupClose); these helpers turn those counts into a nested layout and edit them safely.

// Walk the rows like a bracket matcher. groups[] are in opening order; perRow[i] lists which groups open / close at row i.
export function groupLayout(rows) {
  const stack = [], groups = [], perRow = [], badCloseRows = new Set();
  rows.forEach((r, i) => {
    const opens = [], closes = [];
    for (let k = 0; k < (r.groupOpen || 0); k++) { const g = { start: i, end: null, depth: stack.length }; groups.push(g); stack.push(g); opens.push(groups.length - 1); }
    for (let k = 0; k < (r.groupClose || 0); k++) {
      const g = stack.pop();
      if (!g) { closes.push(null); badCloseRows.add(i); } else { g.end = i; closes.push(groups.indexOf(g)); }
    }
    perRow.push({ opens, closes });
  });
  return { groups, perRow, badCloseRows, unmatched: groups.filter((g) => g.end == null), balanced: badCloseRows.size === 0 && !groups.some((g) => g.end == null) };
}

// Can the ticked rows be wrapped in a new group without crossing an existing one?
export function canGroup(rows, ids) {
  const idx = rows.map((r, i) => (ids.has(r.id) ? i : -1)).filter((i) => i >= 0);
  if (idx.length < 2) return { ok: false, reason: "Tick two or more rows to group them" };
  const i = idx[0], j = idx[idx.length - 1];
  if (j - i + 1 !== idx.length) return { ok: false, reason: "Tick rows that are next to each other" };
  const L = groupLayout(rows);
  if (!L.balanced) return { ok: false, reason: "Fix the unbalanced brackets first" };
  for (const g of L.groups) {
    if (g.start === i && g.end === j) return { ok: false, reason: "Those rows are already a group" };
    if ((g.start < i && g.end >= i && g.end < j) || (g.start > i && g.start <= j && g.end > j)) return { ok: false, reason: "That would cross an existing group" };
  }
  return { ok: true, i, j };
}

export function groupRows(rows, ids) {
  const c = canGroup(rows, ids);
  if (!c.ok) return rows;
  return rows.map((r, k) => (k === c.i ? { ...r, groupOpen: (r.groupOpen || 0) + 1 } : r)).map((r, k) => (k === c.j ? { ...r, groupClose: (r.groupClose || 0) + 1 } : r));
}

// Remove one group (by its index in groupLayout().groups): drops exactly that pair of brackets.
export function ungroup(rows, groupIndex) {
  const g = groupLayout(rows).groups[groupIndex];
  if (!g) return rows;
  return rows.map((r, k) => {
    let n = r;
    if (k === g.start) n = { ...n, groupOpen: Math.max(0, (n.groupOpen || 0) - 1) };
    if (g.end != null && k === g.end) n = { ...n, groupClose: Math.max(0, (n.groupClose || 0) - 1) };
    return n;
  });
}

// Delete a row without leaving stray brackets: pairs wholly on the row vanish, other brackets move to a neighbour.
export function removeRow(rows, id) {
  const i = rows.findIndex((r) => r.id === id);
  if (i < 0) return rows;
  const r = rows[i], pairs = Math.min(r.groupOpen || 0, r.groupClose || 0);
  let open = (r.groupOpen || 0) - pairs, close = (r.groupClose || 0) - pairs;
  const rest = rows.filter((x) => x.id !== id).map((x) => ({ ...x }));
  if (open && rest[i]) rest[i].groupOpen = (rest[i].groupOpen || 0) + open;
  if (close && rest[i - 1]) rest[i - 1].groupClose = (rest[i - 1].groupClose || 0) + close;
  return rest;
}

// ---- Moving rows and whole groups ----------------------------------------------------------------------------------------------
// Rows are turned into a tree (groups contain rows and groups), edited as a tree, and flattened back, so moves behave like they look:
// a row leaves its group and joins whatever level it is dropped at, a group left empty disappears, and a moved row or group takes on
// the AND/OR already used at its new level. A group that wraps only the moved row moves with it.

export function rowsToTree(rows) {
  const L = groupLayout(rows);
  if (!L.balanced) return null;
  const root = { kind: "root", children: [], parent: null }, stack = [root];
  rows.forEach((r, i) => {
    for (const gi of L.perRow[i].opens) { const top = stack[stack.length - 1], n = { kind: "group", gi, joiner: r.joiner, children: [], parent: top }; top.children.push(n); stack.push(n); }
    const top = stack[stack.length - 1];
    top.children.push({ kind: "row", row: r, joiner: r.joiner, parent: top });
    for (let k = 0; k < (r.groupClose || 0); k++) stack.pop();
  });
  return root;
}

export function treeToRows(root) {
  const out = [];
  const walk = (n) => {
    if (n.kind === "row") { out.push({ ...n.row, groupOpen: 0, groupClose: 0, joiner: n.joiner }); return; }
    const start = out.length;
    n.children.forEach(walk);
    if (out.length === start) return;                                  // an empty group disappears
    out[start].groupOpen += 1; out[out.length - 1].groupClose += 1;
    out[start].joiner = n.joiner;                                      // a group's own connector sits on its first row (outermost group wins)
  };
  root.children.forEach(walk);
  return out;
}

const at = (n) => n.parent.children.indexOf(n);
const findRow = (n, id) => (n.kind === "row" ? (n.row.id === id ? n : null) : n.children.reduce((f, c) => f || findRow(c, id), null));
const findGroup = (n, gi) => (n.kind === "row" ? null : n.kind === "group" && n.gi === gi ? n : n.children.reduce((f, c) => f || findGroup(c, gi), null));
const unitOfRow = (n) => { while (n.parent.kind === "group" && n.parent.children.length === 1) n = n.parent; return n; };
const climbFirst = (n) => { while (n.parent.kind === "group" && at(n) === 0) n = n.parent; return n; };
const climbLast = (n) => { while (n.parent.kind === "group" && at(n) === n.parent.children.length - 1) n = n.parent; return n; };
const sameRows = (a, b) => a.length === b.length && a.every((r, i) => r.id === b[i].id && (r.groupOpen || 0) === (b[i].groupOpen || 0) && (r.groupClose || 0) === (b[i].groupClose || 0) && r.joiner === b[i].joiner);

function insertAt(parent, pos, node, wasFirst, oldJoiner, def) {
  const S = parent.children; S.splice(pos, 0, node);
  if (pos === 0) { if (S.length > 1) S[1].joiner = wasFirst ? (S[2] ? S[2].joiner : S[1].joiner || def) : oldJoiner; }   // the displaced first item needs a real connector
  else node.joiner = S[pos + 1] ? S[pos + 1].joiner : pos - 1 >= 1 ? S[pos - 1].joiner : wasFirst ? def : oldJoiner;
}

// src: { row: id } | { group: gi }.  dst: { anchor: { row: id } | { group: gi }, after: bool, climb: bool } | { into: gi, end: bool }.
// With climb, dropping before the first row of a group / after the last row of a group lands outside that group.
// Returns new rows, the same array if nothing changed, or null if the brackets are unbalanced.
export function moveUnit(rows, src, dst) {
  const root = rowsToTree(rows); if (!root) return null;
  const n0 = src.row !== undefined ? findRow(root, src.row) : findGroup(root, src.group); if (!n0) return null;
  const node = src.row !== undefined ? unitOfRow(n0) : n0;
  const A = dst.into !== undefined ? findGroup(root, dst.into) : dst.anchor.row !== undefined ? findRow(root, dst.anchor.row) : findGroup(root, dst.anchor.group);
  if (!A) return null;
  for (let n = A; n; n = n.parent) if (n === node) return rows;                       // can't drop something into itself
  const def = rows.find((r, i) => i > 0)?.joiner || rows[0]?.joiner || "AND", wasFirst = at(node) === 0, oldJoiner = node.joiner;
  node.parent.children.splice(at(node), 1);
  let parent, pos;
  if (dst.into !== undefined) { parent = A; pos = dst.end ? A.children.length : 0; }
  else { let a = A; if (dst.climb && A.kind === "row") a = dst.after ? climbLast(A) : climbFirst(A); parent = a.parent; pos = at(a) + (dst.after ? 1 : 0); }
  node.parent = parent; insertAt(parent, pos, node, wasFirst, oldJoiner, def);
  const out = treeToRows(root);
  return sameRows(out, rows) ? rows : out;
}

export function moveRowRelative(rows, id, targetId, after) {
  if (id === targetId) return null;
  return moveUnit(rows, { row: id }, { anchor: { row: targetId }, after, climb: true });
}

// One arrow press moves a row (or group) across one boundary: past a neighbouring row or collapsed group, into the first / last position
// of a neighbouring open group, or out of its own group. `collapsed` is a Set of group indexes shown folded. Same array = can't move.
export function stepUnit(rows, src, dir, collapsed = new Set()) {
  const root = rowsToTree(rows); if (!root) return null;
  const n0 = src.row !== undefined ? findRow(root, src.row) : findGroup(root, src.group); if (!n0) return null;
  const node = src.row !== undefined ? unitOfRow(n0) : n0, sibs = node.parent.children, k = at(node), nb = sibs[k + dir];
  const ref = (n) => ({ anchor: n.kind === "row" ? { row: n.row.id } : { group: n.gi } });
  if (nb) {
    if (nb.kind === "group" && !collapsed.has(nb.gi)) return moveUnit(rows, src, { into: nb.gi, end: dir < 0 });
    return moveUnit(rows, src, { ...ref(nb), after: dir > 0, climb: false });
  }
  if (node.parent.kind === "group") return moveUnit(rows, src, { ...ref(node.parent), after: dir > 0, climb: false });
  return rows;
}

// Make the brackets balance: drop closing brackets with no opener, and close any group left open at the end of the rule.
export function fixBrackets(rows) {
  let depth = 0;
  const out = rows.map((r) => { depth += r.groupOpen || 0; const c = Math.min(r.groupClose || 0, depth); depth -= c; return { ...r, groupOpen: r.groupOpen || 0, groupClose: c }; });
  if (depth > 0 && out.length) out[out.length - 1].groupClose += depth;
  return out;
}

// The generated rule as coloured tokens. Joined, the tokens equal assembleWithGroups(...) exactly.
// Levels (the top, or the inside of one group) that use both AND and OR with no brackets between them. `rows` / `ids` are the odd connectors only.
// Returns { rows: Set of row indexes whose connector is at such a level, groups: Set of group indexes, root: bool }.
export function mixedLevels(rows) {
  const root = rowsToTree(rows), ids = new Set(), groups = new Set(); let top = false;
  if (!root) return { rows: new Set(), ids, groups, root: false };
  const firstRow = (n) => (n.kind === "row" ? n.row : firstRow(n.children[0]));
  const walk = (n) => {
    if (n.kind === "row") return;
    const js = n.children.slice(1).map((c) => ({ id: firstRow(c).id, j: String(c.joiner).toUpperCase() }));
    if (new Set(js.map((x) => x.j)).size > 1) {
      const cnt = {}; js.forEach((x) => (cnt[x.j] = (cnt[x.j] || 0) + 1));
      const max = Math.max(...Object.values(cnt));
      js.forEach((x) => { if (cnt[x.j] < max || Object.values(cnt).every((c) => c === max)) ids.add(x.id); });   // flag the odd connector(s); an even split flags all
      if (n.kind === "group") groups.add(n.gi); else top = true;
    }
    n.children.forEach(walk);
  };
  walk(root);
  return { rows: new Set(rows.map((r, i) => (ids.has(r.id) ? i : -1)).filter((i) => i >= 0)), ids, groups, root: top };
}
export const mixedJoinerRows = (rows) => mixedLevels(rows).rows;

export function outputSegments(rows, buildCond, needsWrap = () => true) {
  const L = groupLayout(rows), out = [], mixed = mixedJoinerRows(rows);
  rows.forEach((r, i) => {
    if (i > 0) out.push({ t: "text", s: " " }, { t: "op", s: String(r.joiner), bad: mixed.has(i) }, { t: "text", s: " " });
    L.perRow[i].opens.forEach((gi) => out.push({ t: "open", s: "(", depth: L.groups[gi].depth, bad: L.groups[gi].end == null }));
    const raw = buildCond(r);
    out.push({ t: "text", s: needsWrap(r) ? `(${raw})` : raw });
    L.perRow[i].closes.forEach((gi) => out.push({ t: "close", s: ")", depth: gi == null ? 0 : L.groups[gi].depth, bad: gi == null }));
  });
  return out;
}
