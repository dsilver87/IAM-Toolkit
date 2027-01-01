import { attachSuggest } from "./suggest.js";
import { attrLabel } from "./reference.js";
import { createDraft } from "./lib/drafts.js";
import { reorderBy } from "./lib/reorder.js";
import { sortable, altArrowMove, focusRow, groupHandle, dropZone } from "./reorder.js";
import { undoBar } from "./undo.js";
import { createStatus, copyButton } from "./status.js";
import { createSavedList } from "./saved.js";
import { assembleWithGroups, bracketsBalanced, parseAssembledConditions } from "./lib/ruleAssembly.js";
import { groupLayout, canGroup, groupRows, ungroup, removeRow, outputSegments, mixedJoinerRows, mixedLevels, rowsToTree, moveUnit, stepUnit, fixBrackets } from "./lib/groups.js";

// A text box with a datalist only offers the options that match what is already typed, so a filled box hides the other choices.
// On focus the box is emptied (the old value shows as the placeholder) so the whole list is offered; leave it untouched and the old value comes back.
export function showAllOptions(inp) {
  let prev = null, ph = "", typed = false;
  inp.addEventListener("input", () => { typed = true; delete inp.dataset.held; });
  inp.addEventListener("focus", () => { typed = false; prev = inp.value; if (prev) { ph = inp.placeholder; inp.placeholder = prev; inp.value = ""; inp.dataset.held = prev; } });
  inp.addEventListener("keydown", (e) => { if ((e.key === "Backspace" || e.key === "Delete") && prev && !typed && inp.value === "") { typed = true; inp.dispatchEvent(new Event("input", { bubbles: true })); } });   // deliberate clear
  inp.addEventListener("blur", () => { if (prev) { if (!typed && inp.value === "") inp.value = prev; inp.placeholder = ph; } prev = null; delete inp.dataset.held; });
  return inp;
}

// Wraps a showAllOptions box with a ✕ that clears it (shown on hover / focus while the box holds a value). Returns the wrapper; the box is inside it.
export function clearable(inp) {
  const wrap = h("span", { class: "clr " + (/\bgrow\b/.test(inp.className) ? "grow" : "") });
  const sync = () => wrap.classList.toggle("has", !!(inp.value || inp.dataset.held));
  const x = h("button", { type: "button", class: "x", tabindex: "-1", "aria-label": "Clear", title: "Clear",
    onmousedown: (e) => e.preventDefault(),                       // keep focus in the box
    onclick: () => { inp.focus(); inp.value = ""; inp.dispatchEvent(new Event("input", { bubbles: true })); sync(); try { inp.showPicker?.(); } catch {} } }, "✕");
  for (const ev of ["input", "focus", "blur", "change"]) inp.addEventListener(ev, sync);
  wrap.append(inp, x); sync();
  return wrap;
}

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else if (k === "text") el.textContent = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  if (tag === "input" && props && props.list) showAllOptions(el);
  return el;
}

const select = (opts, value, onchange, cls = "") =>
  h("select", { class: cls, onchange: (e) => onchange(e.target.value) },
    opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; const el = h("option", { value: v }, l); if (v === value) el.selected = true; return el; }));

function stepper(label, value, onChange) {
  return h("span", { class: "step" }, label,
    h("button", { class: "btn ic", onclick: () => onChange(Math.max(0, value - 1)) }, "−"),
    h("b", {}, String(value)),
    h("button", { class: "btn ic", onclick: () => onChange(value + 1) }, "+"));
}


/**
 * cfg: { id, title, attrs, attrListId, joiners, newRow, patchRow(next, patch),
 *        build(row), renderFields(row, ctx), importCfg, extraChecks(rows, generated),
 *        footer, outputLabel, limit }
 */
export function createBuilder(cfg) {
  const draft = cfg.embed ? { save() {} } : createDraft(cfg.id, (t) => { importTa.value = t; doImport(true); importBox.style.display = "none"; undoer.clear(); });
  let rows = [];
  const picked = new Set();
  let fine = false; try { fine = localStorage.getItem("bracketSteppers") === "1"; } catch {}
  const root = h("div");
  const rowsEl = h("div");
  const warnEl = h("div");
  const outEl = h("pre");
  const countEl = h("span", { class: "hint" });
  const importErr = h("div", { class: "err" });
  const importTa = h("textarea", { rows: 3, class: "grow", placeholder: (cfg.importCfg || {}).placeholder, spellcheck: "false", style: "width:100%" });
  const importBox = h("div", { class: "panel", style: "display:none" }, importTa, importErr,
    h("div", { class: "line" },
      h("button", { class: "btn pri", onclick: () => doImport() }, "Parse into builder"),
      h("button", { class: "btn", onclick: () => { importBox.style.display = "none"; importErr.textContent = ""; } }, "Cancel")),
    h("div", { class: "hint" }, "Replaces the current conditions."));
  const generated = () => assembleWithGroups(rows, cfg.build, cfg.needsWrap);
  const collapsed = new Set();                                   // folded groups, by "g:<first row id>:<n>" (display only)
  const undoer = undoBar({ get: () => rows, set: (s) => { rows = s; }, redraw: () => renderRows() });
  const snap = (k) => undoer.snap(k);

  function doImport(quiet) {
    try {
      const pre = cfg.importCfg.precheck && cfg.importCfg.precheck(importTa.value); if (pre) throw new Error(pre);
      if (cfg.importCfg.detect && cfg.importCfg.detect(importTa.value)) {
        if (quiet !== true) snap(); rows = cfg.importCfg.parseAll(importTa.value).map((r) => cfg.newRow(r));
        importErr.textContent = ""; importBox.style.display = "none"; importTa.value = "";
        renderRows(); return;
      }
      const sk = parseAssembledConditions(importTa.value, cfg.importCfg.joinerRe, cfg.importCfg.atomRe, cfg.implicitWrap);
      if (quiet !== true) snap(); rows = sk.map((s) => cfg.newRow({ ...cfg.importCfg.atomParser(s.conditionText), groupOpen: s.groupOpen, groupClose: s.groupClose, joiner: cfg.importCfg.normalizeJoiner(s.joiner) }));
      importErr.textContent = ""; importBox.style.display = "none"; importTa.value = "";
      renderRows();
    } catch (e) { importErr.textContent = e.message; }
  }

  function update(id, patch, rerender = false) {
    snap("u:" + id);
    rows = rows.map((r) => (r.id === id ? cfg.patchRow({ ...r, ...patch }, patch) : r));
    rerender ? renderRows() : renderOutput();
  }
  // a connector change can create or clear a mixed AND/OR level, so the list is redrawn (the warning and outlines live in it); focus stays on the dropdown
  function setJoiner(id, v) { update(id, { joiner: v }, true); rowsEl.querySelector(`select[data-jid="${id}"]`)?.focus(); }
  const remove = (id) => { snap(); rows = removeRow(rows, id); renderRows(); };
  const insertAfter = (id) => { snap(); const i = rows.findIndex((r) => r.id === id); rows = [...rows.slice(0, i + 1), cfg.newRow(), ...rows.slice(i + 1)]; renderRows(); };
  const applyMove = (out) => { if (!out || out === rows) return; snap(); rows = out; renderRows(); };
  const groupKeys = (L) => L.groups.map((g, gi) => { let o = 0; for (let k = 0; k < gi; k++) if (L.groups[k].start === g.start) o++; return `g:${rows[g.start].id}:${o}`; });
  const colSet = (L, keys) => new Set(keys.map((k, i) => (collapsed.has(k) ? i : -1)).filter((i) => i >= 0));
  const srcOf = (rid, L, keys) => { if (String(rid).startsWith("g:")) { const gi = keys.indexOf(rid); return gi < 0 ? null : { group: gi }; } const r = rows.find((x) => String(x.id) === String(rid)); return r ? { row: r.id } : null; };
  // one arrow press / Alt+arrow: across one boundary (past a row, into or out of a group). Unbalanced brackets fall back to a plain swap.
  function step(rid, d, act) {
    const L = groupLayout(rows), keys = L.balanced ? groupKeys(L) : [], src = srcOf(rid, L, keys); if (!src) return;
    let out;
    if (L.balanced) out = stepUnit(rows, src, d, colSet(L, keys));
    else { const i = rows.findIndex((r) => r.id === src.row), j = i + d; out = j < 0 || j >= rows.length ? rows : reorderBy(rows, i, j, d > 0); }
    if (!out || out === rows) return;
    snap(); rows = out; renderRows(); focusRow(rowsEl, rid, act);
  }

  const groupBtn = h("button", { class: "btn sm", onclick: () => { snap(); rows = groupRows(rows, picked); picked.clear(); renderRows(); } }, "Group selected");
  const groupHint = h("span", { class: "hint grow" });
  const refreshTools = () => {
    const c = canGroup(rows, picked);
    groupBtn.disabled = !c.ok;
    groupHint.textContent = c.ok ? `${picked.size} rows ticked — they will be wrapped in ( )` : c.reason;
  };
  const fineBox = h("button", { type: "button", class: "pill" + (fine ? " on" : ""), "aria-pressed": String(fine), title: "Show the raw ( and ) counters on every row",
    onclick: (e) => { fine = !fine; e.currentTarget.classList.toggle("on", fine); e.currentTarget.setAttribute("aria-pressed", String(fine)); try { localStorage.setItem("bracketSteppers", fine ? "1" : "0"); dispatchEvent(new Event("iam-settings-changed")); } catch {} renderRows(); } }, "Fine-tune brackets");
  const toolsEl = h("div", { class: "line gtools" }, groupBtn,
    h("button", { class: "btn sm", onclick: () => { picked.clear(); renderRows(); } }, "Clear ticks"), groupHint, fineBox);

  function renderRows() {
    for (const id of [...picked]) if (!rows.some((r) => r.id === id)) picked.delete(id);
    const L = groupLayout(rows), keys = L.balanced ? groupKeys(L) : [], cols = colSet(L, keys);
    const can = (src, d) => { if (!L.balanced) { const i = rows.findIndex((r) => r.id === src.row); return i + d >= 0 && i + d < rows.length; } const o = stepUnit(rows, src, d, cols); return !!o && o !== rows; };
    const stepBtns = (rid, src) => [
      h("button", { class: "btn ic", title: "Move up (Alt+↑)", "data-act": "up", disabled: !can(src, -1), onclick: () => step(rid, -1, "up") }, "↑"),
      h("button", { class: "btn ic", title: "Move down (Alt+↓)", "data-act": "down", disabled: !can(src, 1), onclick: () => step(rid, 1, "down") }, "↓")];

    function makeCard(row, i, showJoiner) {
      const ctx = { update: (p, rr = false) => update(row.id, p, rr) };
      const card = h("div", { "data-rid": String(row.id), class: "row" + (picked.has(row.id) ? " picked" : "") + (L.badCloseRows.has(i) ? " badbr" : "") },
        h("div", { class: "line" },
          h("input", { type: "checkbox", class: "pick", title: "Tick adjacent rows, then press Group selected", checked: picked.has(row.id),
            onchange: (e) => { e.target.checked ? picked.add(row.id) : picked.delete(row.id); card.classList.toggle("picked", e.target.checked); refreshTools(); } }),
          showJoiner ? mixFlag(select(cfg.joiners, row.joiner, (v) => setJoiner(row.id, v), "joiner"), row.id) : h("span", { style: "width:64px" }),
          clearable(attachSuggest(showAllOptions(h("input", { class: "grow mono", value: row.attr, spellcheck: "false",
            oninput: (e) => ctx.update({ attr: e.target.value }), onchange: () => renderRows() })), () => (cfg.attrs && cfg.attrs.length ? cfg.attrs : [...(document.getElementById(cfg.attrListId)?.options || [])].map((o) => o.value)), { hint: attrLabel })),
          ...(cfg.rowExtras ? cfg.rowExtras(row, ctx, h, select) : [])),
        (() => { const f = cfg.renderFields(row, ctx, h, select); f.classList.add("fields"); return f; })(),
        L.badCloseRows.has(i) ? h("div", { class: "err" }, "Extra ) here — there is no matching ( before this row.") : null,
        fine ? h("div", { class: "line" },
          stepper("(", row.groupOpen, (v) => ctx.update({ groupOpen: v }, true)),
          stepper(")", row.groupClose, (v) => ctx.update({ groupClose: v }, true))) : null,
        h("div", { class: "line racts" }, h("span", { class: "spacer" }), ...stepBtns(String(row.id), { row: row.id }),
          h("button", { class: "btn ic", title: "Insert below", onclick: () => insertAfter(row.id) }, "+"),
          h("button", { class: "btn ic", title: "Delete", onclick: () => remove(row.id) }, "✕")));
      if (L.balanced) {
        card.querySelector(".line").prepend(groupHandle(card, { scope: cfg.id, src: { row: row.id } }));
        dropZone(card, { scope: cfg.id, onDrop: (src, { after }) => applyMove(moveUnit(rows, src, { anchor: { row: row.id }, after, climb: true })) });
      } else {
        card.querySelector(".line").prepend(sortable(card, { scope: cfg.id, getIndex: () => i, onMove: (from, to, info) => { snap(); rows = reorderBy(rows, from, info.over, info.after); renderRows(); } }));
      }
      return card;
    }

    const rootBox = h("div"), mixed = mixedLevels(rows);
    const mixFlag = (el, id) => { el.dataset.jid = String(id); if (mixed.ids.has(id)) { el.classList.add("mixbad"); el.title = "This connector differs from the others at this level"; } return el; };
    const mixMsg = (where) => `AND and OR are mixed ${where} without brackets, so the evaluation order may not be what you expect. Group the conditions you want together.`;
    if (L.balanced && rows.length) {
      const leaves = (n) => (n.kind === "row" ? [n.row] : n.children.flatMap(leaves));
      const renderNode = (n, depth) => {
        if (n.kind === "row") return makeCard(n.row, -1, n.parent.children.indexOf(n) > 0);
        const gi = n.gi, key = keys[gi], isCol = collapsed.has(key), first = n.parent.children.indexOf(n) === 0, startRow = rows[L.groups[gi].start], ls = leaves(n);
        const isMixed = mixed.groups.has(gi);
        const box = h("div", { class: `grp d${depth % 4}${depth >= 3 ? " deep" : ""}${isCol ? " collapsed" : ""}${isMixed ? " mixed" : ""}`, "data-rid": key });
        const head = h("div", { class: "grp-h" },
          groupHandle(box, { scope: cfg.id, src: { group: gi }, title: "Drag the whole group" }),
          h("button", { class: "btn ic tgl", "aria-expanded": String(!isCol), title: isCol ? "Expand group" : "Collapse group (then it can be moved as one block)",
            onclick: () => { isCol ? collapsed.delete(key) : collapsed.add(key); renderRows(); } }, isCol ? "▸" : "▾"),
          isCol ? h("input", { type: "checkbox", class: "pick", title: "Tick to group this whole block with its neighbours", checked: ls.every((r) => picked.has(r.id)),
            onchange: (e) => { ls.forEach((r) => (e.target.checked ? picked.add(r.id) : picked.delete(r.id))); renderRows(); } }) : null,
          first ? null : mixFlag(select(cfg.joiners, startRow.joiner, (v) => setJoiner(startRow.id, v), "joiner"), startRow.id),
          h("span", { class: "grp-t" }, "Group"),
          isCol ? h("span", { class: "grp-sum" }, `${ls.length} condition${ls.length === 1 ? "" : "s"}: ${ls.slice(0, 4).map((r) => r.attr || "(blank)").join(", ")}${ls.length > 4 ? ", …" : ""}`) : null,
          h("span", { class: "spacer" }),
          ...stepBtns(key, { group: gi }),
          h("button", { class: "btn", title: "Remove this group's brackets (keeps the conditions)", onclick: () => { snap(); rows = ungroup(rows, gi); renderRows(); } }, "Ungroup"));
        box.append(head);
        if (isMixed) box.append(h("div", { class: "err mixmsg line" }, h("span", { class: "grow" }, mixMsg("inside this group")),
          isCol ? h("button", { class: "btn", onclick: () => { collapsed.delete(key); renderRows(); } }, "Expand") : null));
        if (isCol) dropZone(box, { scope: cfg.id, onDrop: (src, { after }) => applyMove(moveUnit(rows, src, { anchor: { group: gi }, after, climb: false })) });
        else {
          dropZone(head, { scope: cfg.id, mode: "into", onDrop: (src) => applyMove(moveUnit(rows, src, { into: gi, end: false })) });
          const top = h("div", { class: "grp-drop start" }, "Drop here to add to the start of this group");
          dropZone(top, { scope: cfg.id, mode: "into", onDrop: (src) => applyMove(moveUnit(rows, src, { into: gi, end: false })) });
          box.append(top);
          n.children.forEach((c) => box.append(renderNode(c, depth + 1)));
          const strip = h("div", { class: "grp-drop end" }, "Drop here to add to the end of this group");
          dropZone(strip, { scope: cfg.id, mode: "into", onDrop: (src) => applyMove(moveUnit(rows, src, { into: gi, end: true })) });
          box.append(strip);
          const out = h("div", { class: "grp-drop out after" }, depth ? "Drop here to move out, after this group" : "Drop here to place after this group");
          dropZone(out, { scope: cfg.id, mode: "into", onDrop: (src) => applyMove(moveUnit(rows, src, { anchor: { group: gi }, after: true, climb: false })) });
          const pre = h("div", { class: "grp-drop out before" }, depth ? "Drop here to move out, before this group" : "Drop here to place before this group");
          dropZone(pre, { scope: cfg.id, mode: "into", onDrop: (src) => applyMove(moveUnit(rows, src, { anchor: { group: gi }, after: false, climb: false })) });
          const prev = n.parent.children[n.parent.children.indexOf(n) - 1], frag = document.createDocumentFragment();
          if (prev && prev.kind === "group" && !collapsed.has(keys[prev.gi])) frag.append(box, out); else frag.append(pre, box, out);   // two open groups side by side share one strip
          return frag;
        }
        return box;
      };
      if (mixed.root) rootBox.append(h("div", { class: "err mixmsg line" }, mixMsg("at the top level")));
      rowsToTree(rows).children.forEach((c) => rootBox.append(renderNode(c, 0)));
    } else {
      const stack = [rootBox];
      rows.forEach((row, i) => {
        for (const gi of L.perRow[i].opens) {
          const g = L.groups[gi];
          const box = h("div", { class: `grp d${g.depth % 4}${g.depth >= 3 ? " deep" : ""}${g.end == null ? " bad" : ""}` },
            h("div", { class: "grp-h" }, h("span", {}, g.end == null ? "Group — missing )" : "Group"), h("span", { class: "spacer" }),
              h("button", { class: "btn", title: "Remove this group's brackets (keeps the conditions)", onclick: () => { snap(); rows = ungroup(rows, gi); renderRows(); } }, "Ungroup")));
          stack[stack.length - 1].append(box); stack.push(box);
        }
        stack[stack.length - 1].append(makeCard(row, i, i !== 0));
        for (const gi of L.perRow[i].closes) if (gi != null && stack.length > 1) stack.pop();
      });
    }
    rowsEl.replaceChildren(...rootBox.childNodes);
    refreshTools();
    renderOutput();
    undoer.refresh();
  }

  function renderOutput() {
    const g = generated();
    draft.save(g);
    if (!g) outEl.textContent = "— add a condition —";
    else outEl.replaceChildren(...outputSegments(rows, cfg.build, cfg.needsWrap).map((s) => (s.t === "text" ? document.createTextNode(s.s)
      : s.t === "op" ? h("span", { class: `op${s.bad ? " bad" : ""}` }, s.s)
      : h("span", { class: `bk g${s.depth % 4}${s.bad ? " bad" : ""}` }, s.s))));
    const w = [];
    if (!bracketsBalanced(rows)) w.push(h("div", { class: "err line" }, h("span", { class: "grow" }, "⚠ Unbalanced brackets — ( and ) counts don't match. Look for the red marks above and in the rule."),
      h("button", { class: "btn", title: "Close any open group at the end and remove stray )", onclick: () => { snap(); rows = fixBrackets(rows); renderRows(); } }, "Fix brackets")));
    for (const m of cfg.extraChecks ? cfg.extraChecks(rows, g) : []) {
      if (m.heading) w.push(h("div", { class: "label", style: "margin-top:10px" }, m.heading));
      else if (m.tip) w.push(h("div", { class: "tip line" }, h("span", { class: "grow" }, m.text),
        m.fix ? h("button", { class: "btn", onclick: () => { rows = m.fix(rows); renderRows(); } }, m.fixLabel || "Apply") : null));
      else w.push(h("div", { class: m.err ? "err" : "warn" }, m.text));
    }
    warnEl.replaceChildren(...w);
    countEl.textContent = cfg.limit ? `${g.length} / ${cfg.limit} chars` : "";
    try { const none = !generated(); copyBtn.disabled = none; saveBtn.disabled = none; } catch {}
    if (cfg.onChange) cfg.onChange(rows);
  }

  const savedList = cfg.embed ? null : createSavedList(cfg.id, "Saved rules", (text) => { importTa.value = text; importBox.style.display = "block"; doImport(); });

  const status = createStatus();
  const copyStatus = createStatus(), copyBtn = copyButton(copyStatus, () => generated(), { title: "Copy the generated rule" });
  const saveBtn = h("button", { class: "btn", onclick: () => { const g = generated(); if (!g) return; savedList.save(g); status.show("Saved", { kind: "neu", ttl: 2000 }); } }, "Save");

  const condPanel = h("div", { class: "panel" },
      h("div", { class: "head" }, h("span", { class: "label" }, cfg.title), h("span", { class: "spacer" }),
        h("button", { class: "btn", onclick: () => { snap(); rows = [...rows, cfg.newRow()]; renderRows(); const f = [...rowsEl.querySelectorAll("input.mono")].pop(); if (f) { f.focus(); f.select(); } } }, "+ Add condition")),
      toolsEl, rowsEl, warnEl);
  root.getRows = () => rows;
  root.setRows = (r) => { snap(); rows = r; renderRows(); };
  root.undoEl = undoer.el;
  if (cfg.embed) root.append(condPanel);
  else {
  // Import, undo/redo, Save and Copy live in the workspace's button row.
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" },
    h("button", { class: "btn", onclick: () => (importBox.style.display = importBox.style.display === "none" ? "block" : "none") }, "Import existing rule…"),
    h("button", { class: "btn", title: "Remove every condition (Undo brings them back)", onclick: () => { if (!rows.length) return; snap(); rows = []; picked.clear(); renderRows(); } }, "Clear all"),
    undoer.el, status.el, h("span", { class: "spacer" }), saveBtn);

  root.append(
    importBox,
    condPanel,
    h("div", { class: "panel" },
      h("div", { class: "head" }, h("span", { class: "label" }, cfg.outputLabel), h("span", { class: "spacer" }), countEl, copyStatus.el, copyBtn),
      outEl),
    h("div", { class: "muted" }, cfg.footer));
  }
  altArrowMove(rowsEl, (rid, d) => step(rid, d, null));
  undoer.keys(root);
  renderRows();
  if (savedList) root.rail = { label: "Saved items", saved: [savedList.el], saveCopy: (t, n) => savedList.save(t, n),
    snippets: (cfg.snippets || []).map((s) => ({ name: s.name, text: assembleWithGroups(s.rows.map((r) => cfg.newRow(r)), cfg.build, cfg.needsWrap), load: () => root.setRows(s.rows.map((r) => cfg.newRow(r))) })) };
  return root;
}

// "Try an example" chips for tools that open empty. apply(value) should fill the input and run the tool.
export const exampleChips = (items, apply) => h("div", { class: "chips", style: "margin-top:6px" }, h("span", { class: "hint", style: "align-self:center" }, "Try an example:"),
  ...items.map(([label, val]) => h("button", { onclick: () => apply(typeof val === "function" ? val() : val) }, label)));
