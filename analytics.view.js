import { h, showAllOptions, clearable } from "./builder.js";
import { attachSuggest } from "./suggest.js";
import { suggestRef } from "./refsuggest.js";
import { refCache, attrLabel } from "./reference.js";
import { endpointRank } from "./lib/reference.js";
import { createDraft } from "./lib/drafts.js";
import { undoBar } from "./undo.js";
import { createStatus, copyButton } from "./status.js";
import { createSavedList } from "./saved.js";
import { SCHEMA, joinsOf, orderOf, rootOf, fixedCols, FROMS, setFrom, setTable, TABLE_LABELS, ACTIONS, OPS, DATE_MODES, newState, newCond, tablesOn, colInfo, allColumns, buildSql, parseSql, defaultOp, EXAMPLES } from "./lib/analytics.js";

const TYPE_WORD = { t: "text", n: "number", d: "date", b: "true / false" };
const sel = (opts, value, onchange, label, cls = "") => h("select", { class: cls, "aria-label": label, onchange: (e) => onchange(e.target.value) },
  opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; const el = h("option", { value: v }, l); if (v === value) el.selected = true; return el; }));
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
  const GROUP_NOTE = { ua: "links users to accounts", u: "the account's user (none for orphan accounts)", a: "", e: "", ae: "an account's entitlements", ev: "the entitlement values", et: "the entitlement types", ss: "the endpoint's security system", m: "the user's manager" };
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
  function drawTables() {
    const J = joinsOf(s), root = rootOf(s);
    const row = (a) => {
      const on = !!s.tables[a], dep = J[a].needs[0];
      const fixed = J[a].always;
      return h("div", { class: "trow", style: `padding-left:${(a === "ev" ? 1 : a === "et" ? 2 : 0) * 18}px` },
        h("label", { class: "chk-lbl tname" }, h("input", { type: "checkbox", checked: on || false, "aria-label": `Join ${SCHEMA[a].table}`, onchange: (e) => toggleTable(a, e.target.checked) }), " ", h("span", { class: "mono" }, TABLE_LABELS[a])),
        h("span", { class: "hint tnote" }, [GROUP_NOTE[a], dep === root ? "" : "needs " + SCHEMA[dep].table].filter(Boolean).join(" · ")),
        on ? (fixed ? h("span", { class: "hint" }, "LEFT JOIN (always)") : sel([["INNER", "INNER JOIN"], ["LEFT", "LEFT JOIN"]], s.tables[a], (v) => { snap(); s.tables[a] = v; draw(); }, `Join type for ${SCHEMA[a].table}`)) : null);
    };
    tablesEl.replaceChildren(
      h("div", { class: "trow" }, h("span", { class: "chk-lbl tname" }, h("span", { class: "hint" }, "Start from "), sel(FROMS, s.from, changeFrom, "Start from")),
        h("span", { class: "hint tnote" }, s.from === "accounts" ? "one row per account; users are optional" : "one row per user; accounts hang off the user")),
      h("div", { class: "trow" }, h("span", { class: "chk-lbl tname" }, h("span", { class: "tchip lock" }, SCHEMA[root].table + " " + root)), h("span", { class: "hint tnote" }, "always included")),
      ...orderOf(s).map(row),
      h("div", { class: "hint", style: "margin-top:6px" }, "Joins are written for you (for example ua.userkey = u.userkey and e.endpointkey = a.endpointkey). Each table can join on its own: INNER keeps only matches, LEFT keeps every row from the table before it."));
  }

  // ---- columns ----
  const addInp = h("input", { class: "mono", style: "width:270px", placeholder: "+ Add a column (type to search)", spellcheck: "false", "aria-label": "Add a column" });
  const addCol = (k) => { if (!colInfo(k) || s.cols.includes(k) || fixedCols(s).includes(k)) return; snap(); s.cols = [...s.cols, k]; addInp.value = ""; draw(); };
  attachSuggest(addInp, () => allColumns(s).filter((k) => !s.cols.includes(k) && !fixedCols(s).includes(k)), { onPick: addCol, hint: colHint, max: 80 });
  addInp.addEventListener("keydown", (e) => { if (e.key === "Enter" && colInfo(addInp.value.trim())) { e.preventDefault(); addCol(addInp.value.trim()); } });
  function moveCol(i, d) { const j = i + d; if (j < 0 || j >= s.cols.length) return; snap(); const c = [...s.cols]; [c[i], c[j]] = [c[j], c[i]]; s.cols = c; draw(); }
  function drawCols() {
    colsEl.replaceChildren(
      h("div", { class: "line" }, ...fixedCols(s).map((k) => h("span", { class: "tchip lock", title: k === "u.username" ? "Saviynt needs the username first" : "An account with no user has no username, so its name is always included" }, k)),
        ...s.cols.map((k, i) => h("span", { class: "tchip", title: colHint(k) }, k,
          h("button", { class: "btn ic mini", "aria-label": `Move ${k} earlier`, disabled: i === 0, onclick: () => moveCol(i, -1) }, "‹"), h("button", { class: "btn ic mini", "aria-label": `Move ${k} later`, disabled: i === s.cols.length - 1, onclick: () => moveCol(i, 1) }, "›"),
          h("button", { class: "btn ic mini", "aria-label": `Remove ${k}`, onclick: () => { snap(); s.cols = s.cols.filter((x) => x !== k); draw(); } }, "✕"))), addInp),
      h("div", { class: "line", style: "margin-top:10px" },
        h("label", { class: "chk-lbl", title: s.from === "accounts" || s.tables.a ? "" : "Needs the accounts table" }, h("input", { type: "checkbox", disabled: !(s.from === "accounts" || s.tables.a), checked: (s.actionable && (s.from === "accounts" || s.tables.a)) || false, onchange: (e) => { snap(); s.actionable = e.target.checked; draw(); } }), " Actionable analytics"),
        s.actionable && (s.from === "accounts" || s.tables.a) ? [h("span", { class: "hint" }, "adds a.accountkey AS acctKey and the action"), sel(ACTIONS, s.action, (v) => { snap(); s.action = v; draw(); }, "Default action")] : h("span", { class: "hint" }, s.from === "accounts" || s.tables.a ? "adds acctKey and a default action so the results can be acted on" : "needs the accounts table"),
        h("span", { class: "spacer" }),
        h("label", { class: "chk-lbl" }, h("input", { type: "checkbox", checked: s.distinct || false, onchange: (e) => { snap(); s.distinct = e.target.checked; draw(); } }), " Distinct")));
  }

  // ---- conditions ----
  function patch(i, p, rerender) { snap("c:" + i); s.conds = s.conds.map((c, k) => (k === i ? { ...c, ...p } : c)); rerender ? drawConds() : null; drawOut(); }
  function setCol(i, k) {
    const info = colInfo(k); if (!info) { patch(i, { col: k }, false); return; }
    const c = s.conds[i], was = colInfo(c.col), ops = OPS[info.t].map((o) => o[0]);
    patch(i, { col: info.alias + "." + info.n, op: ops.includes(c.op) && was && was.t === info.t ? c.op : defaultOp(info.t), ...(was && was.t === info.t ? {} : { val: "", mode: "today" }) }, true);
  }
  function valueBox(c, i) {
    const info = colInfo(c.col); if (!info || c.op === "isnull" || c.op === "notnull" || info.t === "b") return null;
    if (info.t === "d") {
      const date = c.mode === "date", days = c.mode === "daysFrom" || c.mode === "daysAgo";
      return [sel(DATE_MODES, c.mode, (v) => patch(i, { mode: v }, true), "Date"),
        days ? h("input", { class: "mono", style: "width:64px", value: c.days, inputmode: "numeric", "aria-label": "Number of days", spellcheck: "false", oninput: (e) => patch(i, { days: e.target.value }, false) }) : null,
        days ? h("span", { class: "hint" }, "days") : null,
        date ? h("input", { class: "mono", style: "width:120px", value: c.val, placeholder: "yyyy-mm-dd", "aria-label": "Date", spellcheck: "false", oninput: (e) => patch(i, { val: e.target.value }, false) }) : null];
    }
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

  // ---- output ----
  function drawOut() {
    const r = buildSql(s); outEl.textContent = r.sql;
    problemsEl.replaceChildren(...r.problems.map((p) => h("div", { class: "chk warn" }, `Condition ${p.i + 1} is left out: ${p.text}`)));
    notesEl.replaceChildren(...r.notes.map((n) => h("div", { class: "chk info" }, n)));
    draft.save(s.cols.length || s.conds.length || s.actionable || s.distinct || s.from !== "users" || JSON.stringify(s.tables) !== JSON.stringify(newState().tables) ? r.sql : "");
  }
  function draw() { drawTables(); drawCols(); drawConds(); drawOut(); }

  const savedList = createSavedList("analytics", "Saved queries", (t) => doImport(t, false));
  const copyStatus = createStatus(), copyBtn = copyButton(copyStatus, () => sql(), { title: "Copy the SQL", what: "SQL" });
  const saveBtn = h("button", { class: "btn", onclick: () => { savedList.save(sql()); status.show("Saved", { kind: "neu", ttl: 2000 }); } }, "Save");
  const root = h("div");
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" },
    h("button", { class: "btn", onclick: () => (importBox.style.display = importBox.style.display === "none" ? "block" : "none") }, "Import existing query…"),
    h("button", { class: "btn", title: "Back to the base query (Undo brings it back)", onclick: () => { snap(); s = newState(); draw(); } }, "Clear all"),
    undoer.el, status.el, h("span", { class: "spacer" }), saveBtn);
  root.append(importBox,
    h("div", { class: "panel" }, h("span", { class: "label" }, "Tables"), tablesEl),
    h("div", { class: "panel" }, h("span", { class: "label" }, "Columns"), colsEl),
    h("div", { class: "panel" }, h("div", { class: "head" }, h("span", { class: "label" }, "Conditions"), h("span", { class: "spacer" }), h("button", { class: "btn", onclick: () => { snap(); s.conds = [...s.conds, newCond()]; draw(); } }, "+ Add condition")), condsEl),
    h("div", { class: "panel" }, h("div", { class: "head" }, h("span", { class: "label" }, "Generated SQL"), h("span", { class: "spacer" }), copyStatus.el, copyBtn), outEl, problemsEl, notesEl),
    h("div", { class: "muted" }, "Paste the SQL into Saviynt's Analytics Data Analyzer. Tables and columns follow Saviynt's schema guide; an AND or OR in a condition starts or continues a group, so OR splits the conditions into bracketed groups."));
  root.rail = { label: "Saved items", saved: [savedList.el], saveCopy: (t, n) => savedList.save(t, n),
    snippets: EXAMPLES.map((e) => ({ name: e.name, text: buildSql(e.state).sql, load: () => { snap(); s = structuredClone(e.state); draw(); } })) };
  undoer.keys(root);
  draw();
  return root;
}
