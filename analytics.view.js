import { h, showAllOptions, clearable } from "./builder.js";
import { chip as toggleChip, segmented } from "./chips.js";
import { outputBar } from "./outputbar.js";
import { attachSuggest } from "./suggest.js";
import { suggestRef } from "./refsuggest.js";
import { refCache, attrLabel } from "./reference.js";
import { endpointRank } from "./lib/reference.js";
import { createDraft } from "./lib/drafts.js";
import { undoBar } from "./undo.js";
import { createStatus, copyButton } from "./status.js";
import { createSavedList } from "./saved.js";
import { sortable } from "./reorder.js";
import { moveIndex } from "./lib/reorder.js";
import { countName, SCHEMA, rootOf, joinsOf, orderOf, fixedCols, hasAccounts, treeOf, FROMS, setFrom, setTable, setActionable, setCount, TABLE_LABELS, ENUMS, ACTIONS, OPS, DATE_MODES, newState, newCond, tablesOn, colInfo, allColumns, buildSql, parseSql, defaultOp, EXAMPLES } from "./lib/analytics.js";

const TYPE_WORD = { t: "text", n: "number", d: "date", b: "true / false" };
const sel = (opts, value, onchange, label, cls = "") => h("select", { class: cls, "aria-label": label, onchange: (e) => onchange(e.target.value) },
  opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; const el = h("option", { value: v }, l); if (v === value) el.selected = true; return el; }));
// SQL colours as in a code editor: keywords, strings, numbers and functions; the table aliases keep their table's colour.
const KW = /^(SELECT|DISTINCT|FROM|INNER|LEFT|JOIN|ON|WHERE|AND|OR|AS|IS|NOT|NULL|IN|LIKE|GROUP|BY|ORDER|ASC|DESC|LIMIT|BETWEEN)$/i;
export function highlight(sql) {
  const out = []; let last = 0;
  const span = (cls, text, extra) => { const el = h("span", { class: cls }, text); if (extra) el.classList.add(extra); return el; };
  const alias = new Set(Object.keys(TABLE_LABELS));
  const tokens = sql.matchAll(/('(?:[^']|'')*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)(\s*\()?/g);
  for (const t of tokens) {
    if (t.index > last) out.push(sql.slice(last, t.index));
    const [full, str, num, word, paren] = t;
    if (str) out.push(span("s", str)); else if (num) out.push(span("n", num));
    else if (paren) { out.push(span("f", word)); out.push(paren); }
    else if (KW.test(word)) out.push(span("k", word));
    else if (alias.has(word) && sql[t.index + word.length] === ".") out.push(span("al", word, "tc-" + word));
    else out.push(word);
    last = t.index + full.length;
  }
  if (last < sql.length) out.push(sql.slice(last)); return out;
}
const colHint = (k) => { const i = colInfo(k); return i ? attrLabel(i.n) || TYPE_WORD[i.t] + (i.note ? " · " + i.note : "") : ""; };

export function createAnalyticsView() {
  let s = newState();
  const status = createStatus(), problemsEl = h("div"), notesEl = h("div"), outEl = h("pre", { class: "mono sqlout" }), condsEl = h("div"), colsEl = h("div"), tablesEl = h("div");
  const undoer = undoBar({ get: () => s, set: (v) => { s = v; }, redraw: () => draw() });
  const snap = (k) => undoer.snap(k);
  const draft = createDraft("analytics", (t) => { try { s = parseSql(t); } catch { return; } draw(); undoer.clear(); });
  const sql = () => buildSql(s).sql;

  // ---- import ----
  const importErr = h("div", { class: "err" });
  const importTa = h("textarea", { rows: 6, class: "grow mono", spellcheck: "false", style: "width:100%", placeholder: "SELECT u.username\nFROM users u\nINNER JOIN user_accounts ua ON ua.userkey = u.userkey\nINNER JOIN accounts a ON a.accountkey = ua.accountkey\nINNER JOIN endpoints e ON e.endpointkey = a.endpointkey\nWHERE ..." });
  const importBox = h("div", { class: "panel", style: "display:none" }, importTa, importErr,
    h("div", { class: "line" }, h("button", { class: "btn pri", onclick: () => doImport(importTa.value, true) }, "Parse into builder"), h("button", { class: "btn", onclick: () => { importBox.style.display = "none"; importErr.textContent = ""; } }, "Cancel")),
    h("div", { class: "hint" }, "Replaces the current query. It reads the builder's own SQL and tidy hand-written queries that join the same tables."));
  function doImport(text, fromBox) {
    try { const next = parseSql(text); snap(); s = next; importErr.textContent = ""; if (fromBox) { importBox.style.display = "none"; importTa.value = ""; } draw(); }
    catch (e) { importErr.textContent = e.message; if (!fromBox) status.show(e.message, { kind: "bad", ttl: 6000 }); }
  }

  // ---- tables ----
  const GROUP_NOTE = { t: "the task that created the account", te: "the task that granted the entitlement", ua: "links users to accounts", u: "the account's user (none for orphan accounts)", a: "", e: "", ae: "an account's entitlements", ev: "the entitlement values", et: "the entitlement types", ss: "the endpoint's security system", m: "the user's manager" };
  const FROM_NOTE = { users: "one row per user; accounts hang off the user", accounts: "one row per account; users are optional", endpoints: "one row per endpoint; accounts and users hang off it", tasks: "one row per Saviynt task; its user and account are optional" };
  const seg = (opts, value, onpick, label) => h("div", { class: "segmented", role: "group", "aria-label": label }, opts.map(([v, l]) => h("button", { type: "button", class: v === value ? "on" : "", "aria-pressed": String(v === value), onclick: () => { if (v !== value) onpick(v); } }, l)));
  function toggleTable(a, on, join) {
    snap(); const r = setTable(s, a, on, join), before = structuredClone(s); s = r.state;
    if (r.removed) status.show(`Removed ${r.removed} column${r.removed === 1 ? "" : "s"} and condition${r.removed === 1 ? "" : "s"} that used the tables you turned off`, { undo: () => { s = before; draw(); }, ttl: 8000 });
    draw();
  }
  function changeFrom(from) {
    snap(); const before = structuredClone(s), r = setFrom(s, from); s = r.state;
    if (r.removed) status.show(`Removed ${r.removed} column${r.removed === 1 ? "" : "s"} and condition${r.removed === 1 ? "" : "s"} that used tables this start doesn't have`, { undo: () => { s = before; draw(); }, ttl: 8000 });
    draw();
  }
  const dot = (a) => h("span", { class: "tdot tc-" + a, "aria-hidden": "true" });
  // Join rows: each joined table is one row, "INNER JOIN [table]". Rows follow the order the SQL is written in.
  function drawTables() {
    const root = rootOf(s), J = joinsOf(s), order = orderOf(s), on = order.filter((a) => s.tables[a]);
    const needs = (a) => J[a].needs[0], deps = (a) => on.filter((x) => needs(x) === a);
    const change = (fn, okMsg, skip) => {
      snap(); const before = structuredClone(s), was = new Set(tablesOn(s)), r = fn(); s = r.state;
      const added = tablesOn(s).filter((a) => !was.has(a)), msgs = [];
      if (okMsg && added.length > 1) msgs.push(okMsg(added));
      const now = new Set(tablesOn(s)), lost = [...was].filter((a) => !now.has(a) && a !== skip);
      if (lost.length) msgs.push(`Also removed ${lost.map((a) => SCHEMA[a].table).join(", ")}, which needed it`);
      if (r.removed) msgs.push(`Removed ${r.removed} column${r.removed === 1 ? "" : "s"} and condition${r.removed === 1 ? "" : "s"} that used tables you took out`);
      if (msgs.length) status.show(msgs.join(". "), { undo: () => { s = before; draw(); }, ttl: 8000 }); draw();
    };
    const swap = (from, to) => change(() => { const keep = s.tables[from]; const off = setTable(s, from, false), on2 = setTable(off.state, to, true, keep); return { state: on2.state, removed: off.removed + on2.removed }; },
      (added) => `Also joined ${added.filter((a) => a !== to).map((a) => SCHEMA[a].table).join(", ")}, because ${SCHEMA[to].table} needs ${added.length > 2 ? "them" : "it"}`, from);
    const dependents = (a) => on.filter((x) => needs(x) === a);
    const rows = on.map((a, i) => {
      const locked = !!J[a].always, used = new Set(on.filter((x) => x !== a)), need = deps(a).map((x) => SCHEMA[x].table);
      const opts = order.filter((x) => x === a || !used.has(x)).map((x) => [x, TABLE_LABELS[x]]);
      const joinSel = locked ? (() => { const g = segmented([["INNER", "INNER"], ["LEFT", "LEFT"]], "LEFT", () => {}, `Join type, row ${i + 1}`, { title: "This join is always LEFT" }); g.querySelectorAll("button").forEach((b) => { b.disabled = true; }); return g; })()
        : segmented([["INNER", "INNER", "INNER JOIN: only rows that match"], ["LEFT", "LEFT", "LEFT JOIN: keep every row, match if there is one"]], s.tables[a], (j) => { snap(); s.tables[a] = j; draw(); }, `Join type, row ${i + 1}`);
      const tblSel = locked ? h("select", { class: "tsel", "aria-label": `Table, row ${i + 1}`, disabled: true }, h("option", {}, TABLE_LABELS[a])) : sel(opts, a, (to) => { if (to !== a) swap(a, to); }, `Table, row ${i + 1}`, "tsel");
      const rm = h("button", { type: "button", class: "btn ic", "aria-label": need.length ? `Remove ${SCHEMA[a].table} (needed by ${need.join(", ")})` : `Remove ${SCHEMA[a].table}`, disabled: !!need.length || locked,
        title: need.length ? `Needed by ${need.join(", ")}` : locked ? "Always joined" : "Remove this join", onclick: () => change(() => setTable(s, a, false), null, a) }, "✕");
      return h("div", { class: "jrow" }, joinSel, tblSel, h("span", { class: "jon", title: J[a].on }, "ON " + J[a].on, need.length ? h("span", { class: "jneed" }, ` · needed by ${need.join(", ")}`) : null), rm);
    });
    const free = order.filter((a) => !s.tables[a]), ready = free.filter((a) => J[a].needs.every((n) => n === root || s.tables[n]));
    const addTo = ready[0] || free[0];
    const addBtn = h("button", { type: "button", class: "btn sm", disabled: !addTo, onclick: () => change(() => setTable(s, addTo, true, J[addTo] && J[addTo].def || (s.from === "users" ? "INNER" : "LEFT")), (added) => `Also joined ${added.filter((a) => a !== addTo).map((a) => SCHEMA[a].table).join(", ")}, because ${SCHEMA[addTo].table} needs ${added.length > 2 ? "them" : "it"}`) }, "+ Add join");
    tablesEl.replaceChildren(
      h("div", { class: "jfrom" }, h("span", { class: "hint" }, "Start from"), sel(FROMS, s.from, changeFrom, "Start from", "fromsel"), h("span", { class: "hint" }, `${SCHEMA[root].table} ${root}: ${FROM_NOTE[s.from]}`)),
      h("div", { class: "jrows" }, ...rows), h("div", { class: "line", style: "margin-top:8px" }, addBtn, h("span", { class: "hint" }, free.length ? "" : "Every table is joined")),
      h("div", { class: "hint", style: "margin-top:6px" }, "Joins are written for you. INNER keeps only matches, LEFT keeps every row from the table before it. Adding a table also joins the tables it needs."));
  }

  // ---- columns ----
  const addInp = h("input", { class: "mono", style: "width:270px", placeholder: "+ Add a column (type to search)", spellcheck: "false", "aria-label": "Add a column" });
  const addCol = (k) => { if (!colInfo(k) || s.cols.includes(k) || fixedCols(s).includes(k)) return; snap(); s.cols = [...s.cols, k]; addInp.value = ""; draw(); };
  attachSuggest(addInp, () => allColumns(s).filter((k) => !s.cols.includes(k) && !fixedCols(s).includes(k)), { onPick: addCol, hint: colHint, max: 80 });
  addInp.addEventListener("keydown", (e) => { if (e.key === "Enter" && colInfo(addInp.value.trim())) { e.preventDefault(); addCol(addInp.value.trim()); } });
  const moveColTo = (from, to) => { if (from === to || to < 0 || to >= s.cols.length) return; snap(); s.cols = moveIndex(s.cols, from, to); draw(); };
  const tcOf = (k) => " tc-" + String(k).split(".")[0];
  function countLine() {
    const byVal = !!s.countOf, inp = h("input", { class: "mono", style: "width:220px", value: s.countOf, placeholder: "column, such as u.username", spellcheck: "false", "aria-label": "Count distinct values of" });
    attachSuggest(showAllOptions(inp), () => allColumns(s), { hint: colHint, max: 80, onPick: (v) => { inp.value = v; snap("countof"); s.countOf = v; drawOut(); } });
    inp.addEventListener("change", () => { const v = inp.value.trim(), ci = colInfo(v); snap("countof"); s.countOf = ci ? ci.alias + "." + ci.n : v; drawOut(); });
    return h("div", { class: "line", style: "margin-top:8px" }, h("span", { class: "hint" }, "Count"),
      segmented([["rows", "Rows"], ["values", "Distinct values of"]], byVal ? "values" : "rows", (v) => { snap(); s.countOf = v === "values" ? (s.cols[0] || "u.username") : ""; draw(); }, "What to count"),
      byVal ? inp : h("span", { class: "hint" }, "every joined row in each group"),
      h("span", { class: "hint" }, "named"), h("input", { class: "mono", style: "width:110px", value: s.countAs || "", placeholder: "total", "aria-label": "Name of the count (AS)", spellcheck: "false", oninput: (e) => { snap("countas"); s.countAs = e.target.value.trim(); drawSort(); drawOut(); } }),
      h("span", { class: "hint" }, "position"),
      segmented([["last", "Last"], ["first", "First"]], s.countFirst ? "first" : "last", (v) => { snap(); s.countFirst = v === "first"; drawOut(); draw(); }, "Where the count goes in the select"));
  }
  function drawCols() {
    const acc = hasAccounts(s), act = s.actionable && acc;
    colsEl.replaceChildren(
      h("div", { class: "line" }, ...fixedCols(s).map((k) => h("span", { class: "tchip lock" + tcOf(k), title: k === "u.username" ? "Saviynt needs the username first" : "Actionable analytics keeps the name of what it acts on" }, k)),
        ...s.cols.map((k, i) => { const chip = h("span", { class: "tchip" + tcOf(k), title: colHint(k), "data-rid": String(i), tabindex: "0",
            onkeydown: (e) => { if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); const j = i + (e.key === "ArrowLeft" ? -1 : 1); moveColTo(i, j); colsEl.querySelector(`[data-rid="${Math.max(0, Math.min(s.cols.length - 1, j))}"]`)?.focus(); } } }, k,
          h("input", { class: "chipas mono", value: (s.aliases || {})[k] || "", placeholder: "AS name", "aria-label": `Name for ${k} (AS)`, title: "Optional name for this column in the result (AS name)", spellcheck: "false",
            oninput: (e) => { snap("as:" + k); s.aliases = { ...(s.aliases || {}) }; const v = e.target.value.trim(); if (v) s.aliases[k] = v; else delete s.aliases[k]; drawOut(); } }),
          h("button", { class: "btn ic mini", "aria-label": `Remove ${k}`, onclick: () => { snap(); s.cols = s.cols.filter((x) => x !== k); if (s.aliases) { s.aliases = { ...s.aliases }; delete s.aliases[k]; } draw(); } }, "✕"));
          chip.prepend(sortable(chip, { scope: "acols", axis: "x", getIndex: () => i, onMove: (from, to) => moveColTo(from, to), handleClass: "tgrip", title: "Drag to reorder (or Alt+← / Alt+→)" })); return chip; }), addInp),
      h("div", { class: "line", style: "margin-top:10px" },
        toggleChip("Actionable analytics", act || false, (v) => { snap(); s = setActionable(s, v); draw(); }, { title: s.count ? "Not with Count rows" : acc ? "" : "Needs the accounts table", disabled: !acc || s.count }),
        act ? [h("span", { class: "hint" }, "adds a.accountkey AS acctKey and the action; the username and name stay first"), sel(ACTIONS, s.action, (v) => { snap(); s.action = v; draw(); }, "Default action")] : h("span", { class: "hint" }, acc ? "off: pick any columns, in any order" : "needs the accounts table"),
        h("span", { class: "spacer" }),
        toggleChip("Count rows", s.count || false, (v) => { snap(); s = setCount(s, v); draw(); }, { title: act ? "Not with Actionable analytics" : "Group by the selected columns and count the rows in each group", disabled: act }),
        toggleChip("Distinct", s.distinct && !s.count || false, (v) => { snap(); s.distinct = v; draw(); }, { title: s.count ? "Not with Count rows" : "", disabled: s.count })),
      ...(s.count ? [countLine()] : []));
  }

  // ---- conditions ----
  function patch(i, p, rerender) { snap("c:" + i); s.conds = s.conds.map((c, k) => (k === i ? { ...c, ...p } : c)); rerender ? drawConds() : null; drawOut(); }
  function setCol(i, k) {
    const info = colInfo(k); if (!info) { patch(i, { col: k }, false); return; }
    const c = s.conds[i], was = colInfo(c.col), ops = OPS[info.t].map((o) => o[0]);
    patch(i, { col: info.alias + "." + info.n, op: ops.includes(c.op) && was && was.t === info.t ? c.op : defaultOp(info.t), ...(was && was.t === info.t ? {} : { val: "", mode: "today" }) }, true);
  }
  function valueBox(c, i) {
    const info = colInfo(c.col); if (!info || ["isnull", "notnull", "isblank", "notblank"].includes(c.op) || info.t === "b") return null;
    if (info.t === "d" && (c.op === "nextdays" || c.op === "lastdays")) return [h("input", { class: "mono", style: "width:64px", value: c.days, inputmode: "numeric", "aria-label": "Number of days", spellcheck: "false", oninput: (e) => patch(i, { days: e.target.value }, false) }), h("span", { class: "hint" }, "days")];
    if (info.t === "d") {
      const date = c.mode === "date", days = c.mode === "daysFrom" || c.mode === "daysAgo";
      return [sel(DATE_MODES, c.mode, (v) => patch(i, { mode: v }, true), "Date"),
        days ? h("input", { class: "mono", style: "width:64px", value: c.days, inputmode: "numeric", "aria-label": "Number of days", spellcheck: "false", oninput: (e) => patch(i, { days: e.target.value }, false) }) : null,
        days ? h("span", { class: "hint" }, "days") : null,
        date ? h("input", { class: "mono", style: "width:120px", value: c.val, placeholder: "yyyy-mm-dd", "aria-label": "Date", spellcheck: "false", oninput: (e) => patch(i, { val: e.target.value }, false) }) : null];
    }
    if (ENUMS[c.col] && (c.op === "eq" || c.op === "ne")) return sel([["", "Choose…"], ...ENUMS[c.col].map(([v, l]) => [String(v), `${l} (${v})`])], String(c.val), (v) => patch(i, { val: v }, false), "Value");
    const list = c.op === "in" || c.op === "notin", inp = h("input", { class: "grow mono", value: c.val, placeholder: list ? "a, b, c" : info.t === "n" ? "number" : "value", "aria-label": "Value", spellcheck: "false", oninput: (e) => patch(i, { val: e.target.value }, false) });
    if (info.t === "t") {
      if (c.col === "e.endpointname" && !list) attachSuggest(inp, () => refCache.endpoints.map((e) => e.name), { rank: (t, l) => endpointRank(t, l), hint: (n) => { const e = refCache.endpoints.find((x) => x.name === n); return e ? (e.system ? e.system + " · " : "") + "key " + e.key : ""; } });
      else if (c.col !== "e.endpointname") suggestRef(inp, info.n.toLowerCase(), { list });
    }
    return inp;
  }
  function drawConds() {
    const probs = new Map(buildSql(s).problems.map((p) => [p.i, p.text]));
    condsEl.replaceChildren(...[...s.conds.map((c, i) => {
      const info = colInfo(c.col), colInp = h("input", { class: "grow mono", value: c.col, placeholder: "column, such as e.endpointname", spellcheck: "false", "aria-label": "Column" });
      attachSuggest(showAllOptions(colInp), () => allColumns(s), { hint: colHint, max: 80, onPick: (v) => { colInp.value = v; setCol(i, v); } });
      colInp.addEventListener("change", () => setCol(i, colInp.value.trim()));
      return h("div", { class: "arow" },
        h("div", { class: "line" },
          i === 0 ? h("span", { class: "where" }, "WHERE") : sel(["AND", "OR"], c.join, (v) => patch(i, { join: v }, true), "Join with the condition above", "joiner"),
          clearable(colInp), info ? sel(OPS[info.t], c.op, (v) => patch(i, { op: v }, true), "Operator") : null, valueBox(c, i),
          h("button", { class: "btn ic", "aria-label": `Remove condition ${i + 1}`, onclick: () => { snap(); s.conds = s.conds.filter((_, k) => k !== i); draw(); } }, "✕")),
        probs.has(i) ? h("div", { class: "chk warn" }, probs.get(i)) : null);
    }), ...(s.conds.length ? [] : [h("div", { class: "hint" }, "No conditions yet, so every row is returned.")])]);
  }

  // ---- sort and limit ----
  const sortEl = h("div"), addSortBtn = h("button", { class: "btn sm", onclick: () => { snap(); s.order = [...s.order, { col: "", dir: "ASC" }]; drawSort(); drawOut(); } }, "+ Add sort");
  const limitInp = h("input", { id: "sqlLimit", class: "mono", style: "width:90px", inputmode: "numeric", placeholder: "no limit", "aria-label": "Limit", spellcheck: "false", oninput: (e) => { snap("limit"); s.limit = e.target.value; drawOut(); } });
  const sortCols = () => (s.count ? [...s.cols, countName(s)] : allColumns(s));
  function setSort(i, p) { snap("o:" + i); s.order = s.order.map((o, k) => (k === i ? { ...o, ...p } : o)); drawOut(); }
  function drawSort() {
    addSortBtn.disabled = s.order.length >= 3; limitInp.value = s.limit || "";
    sortEl.replaceChildren(...(s.order.length ? s.order.map((o, i) => {
      const inp = h("input", { class: "grow mono", value: o.col === "total" ? countName(s) : o.col, placeholder: s.count ? `a selected column, or ${countName(s)}` : "column, such as u.enddate", spellcheck: "false", "aria-label": `Sort ${i + 1} column` });
      attachSuggest(showAllOptions(inp), sortCols, { hint: (k) => (k === countName(s) ? "the number of rows in each group" : colHint(k)), max: 80, onPick: (v) => { inp.value = v; setSort(i, { col: s.count && v === countName(s) ? "total" : v }); } });
      inp.addEventListener("change", () => { const v = inp.value.trim(), c = colInfo(v); setSort(i, { col: s.count && v.toLowerCase() === countName(s).toLowerCase() ? "total" : c ? c.alias + "." + c.n : v }); });
      return h("div", { class: "arow" }, h("div", { class: "line" }, h("span", { class: "where" }, i === 0 ? "SORT BY" : "THEN BY"), clearable(inp),
        segmented([["ASC", "Ascending"], ["DESC", "Descending"]], o.dir === "DESC" ? "DESC" : "ASC", (v) => setSort(i, { dir: v }), `Sort ${i + 1} direction`),
        h("button", { class: "btn ic", "aria-label": `Remove sort ${i + 1}`, onclick: () => { snap(); s.order = s.order.filter((_, k) => k !== i); draw(); } }, "✕")));
    }) : [h("div", { class: "hint" }, "No sort, so Saviynt returns the rows in its own order.")]));
  }

  // ---- output ----
  function drawOut() {
    const r = buildSql(s); outEl.replaceChildren(...highlight(r.sql));
    problemsEl.replaceChildren(...r.problems.map((p) => h("div", { class: "chk warn" }, `Condition ${p.i + 1} is left out: ${p.text}`)));
    notesEl.replaceChildren(...r.notes.map((n) => h("div", { class: "chk info" }, n)));
    draft.save(JSON.stringify(s) !== JSON.stringify(newState()) ? r.sql : "");
  }
  function draw() { drawTables(); drawCols(); drawConds(); drawSort(); drawOut(); }

  const savedList = createSavedList("analytics", "Saved queries", (t) => doImport(t, false));
  const saveBtn = h("button", { class: "btn", onclick: () => { savedList.save(sql()); status.show("Saved", { kind: "neu", ttl: 2000 }); } }, "Save");
  const root = h("div");
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" },
    h("button", { class: "btn", onclick: () => (importBox.style.display = importBox.style.display === "none" ? "block" : "none") }, "Import existing query…"),
    h("button", { class: "btn", title: "Back to the base query (Undo brings it back)", onclick: () => { snap(); s = newState(); draw(); } }, "Clear all"),
    undoer.el, status.el, h("span", { class: "spacer" }), saveBtn);
  root.append(importBox,
    h("div", { class: "panel" }, h("span", { class: "label" }, "Tables"), tablesEl),
    h("div", { class: "panel" }, h("span", { class: "label" }, "Select columns"), colsEl),
    h("div", { class: "panel" }, h("div", { class: "head" }, h("span", { class: "label" }, "Where conditions"), h("span", { class: "spacer" }), h("button", { class: "btn", onclick: () => { snap(); s.conds = [...s.conds, newCond()]; draw(); } }, "+ Add condition")), condsEl),
    h("div", { class: "panel" }, h("div", { class: "head" }, h("span", { class: "label" }, "Sort and limit"), h("span", { class: "spacer" }), addSortBtn), sortEl,
      h("div", { class: "line", style: "margin-top:8px" }, h("label", { class: "hint", for: "sqlLimit" }, "Limit"), limitInp, h("span", { class: "hint" }, "rows (blank for all)"))),
    h("div", { class: "panel" }, outputBar({ label: "Generated SQL", get: () => sql(), filename: "query.sql", self: "saviynt-sql-query-builder", status, what: "SQL", copyTitle: "Copy the SQL" }), outEl, problemsEl, notesEl),
    h("div", { class: "muted" }, "Paste the SQL into Saviynt's Analytics Data Analyzer. Tables and columns follow Saviynt's schema guide; an AND or OR in a condition starts or continues a group, so OR splits the conditions into bracketed groups."));
  root.rail = { label: "Saved items", saved: [savedList.el], saveCopy: (t, n) => savedList.save(t, n),
    snippets: EXAMPLES.map((e) => ({ name: e.name, text: buildSql(e.state).sql, load: () => { snap(); s = structuredClone(e.state); draw(); } })) };
  root.loadText = (t) => doImport(t, false);
  undoer.keys(root);
  draw();
  return root;
}
