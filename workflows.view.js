// Workflows: pick a saved pipeline (or build one), paste the input, and read the result.
// The steps come from lib/workflows.js, which uses the same functions as the Lists and Merge CSV tools.
import { h } from "./builder.js";
import { chip } from "./chips.js";
import { createStatus, copyButton } from "./status.js";
import { send, receive } from "./handoff.js";
import { parseCsv } from "./lib/csv.js";
import { decodeBytes } from "./lib/csvmerge.js";
import { cleanFindPresets, STARTER_PRESETS } from "./lib/findreplace.js";
import { csvTable, importWorkflows, MAX_DESCRIPTION, STEP_TYPES, STEP_ORDER, SORTS, CASES, COMPARES, SEPARATORS, CHUNKS, EXTRACTS, FORMATS, FINAL_TYPES, MAX_STEPS, MAX_WORKFLOWS, STARTER_WORKFLOWS, cleanWorkflows, buildWorkflowsFile, parseWorkflowsFile, cleanWorkflowName, runWorkflow, csvHeaders, plural } from "./lib/workflows.js";

const put = (el, ...k) => el.replaceChildren(...k.flat().filter((x) => x != null && x !== false));
const clip = (t, n = 40) => (String(t).length > n ? String(t).slice(0, n) + "…" : String(t));
const clone = (v) => JSON.parse(JSON.stringify(v));
const sel = (opts, v, cb, label) => h("select", { "aria-label": label, onchange: (e) => cb(e.target.value) },
  opts.map((o) => { const [val, l] = Array.isArray(o) ? o : [o, o]; const el = h("option", { value: val }, l); if (String(val) === String(v)) el.selected = true; return el; }));

export function createWorkflowsView() {
  const status = createStatus();
  let pending = null, input = "", steps = [], desc = "", flows = cleanWorkflows(STARTER_WORKFLOWS), pick = "", form = null, findSaved = cleanFindPresets(STARTER_PRESETS), headKey = "", edited = false, savedDirty = false;
  const root = h("div"), inputEl = h("div", { class: "panel" }), flowEl = h("div", { class: "panel" }), resultEl = h("div", { class: "panel" });
  const stepsEl = h("div"), savedEl = h("div"), formEl = h("div"), addEl = h("div", { class: "line" });
  let cards = [];

  // ---- storage ----
  const load = () => { try { chrome.storage.local.get(["workflows", "findPresets"]).then((r) => {
    if (r.workflows !== undefined) flows = cleanWorkflows(r.workflows);
    if (r.findPresets !== undefined) findSaved = cleanFindPresets(r.findPresets);
    if (!edited) { steps = []; pick = ""; if (flows.length) { choose(flows[0].name); return; } }
    drawSaved(); drawSteps();
  }).catch(() => {}); } catch {} };
  const store = async () => { try { await chrome.storage.local.set({ workflows: flows }); } catch {} };
  try { chrome.storage.onChanged.addListener((ch, area) => { if (area !== "local") return; if (ch.workflows) { flows = cleanWorkflows(ch.workflows.newValue); if (!flows.some((w) => w.name === pick)) pick = ""; drawSaved(); } if (ch.findPresets) { findSaved = cleanFindPresets(ch.findPresets.newValue); drawSteps(); } }); } catch {}

  // ---- input ----
  const ta = h("textarea", { rows: 7, style: "width:100%;box-sizing:border-box;margin-top:5px", spellcheck: "false", placeholder: "Paste a CSV with a header row (for example the user column of a task export), or a list with one item per line", oninput: (e) => { input = e.target.value; inputChanged(); } });
  const inInfo = h("div", { class: "hint", style: "margin-top:4px" });
  const fileInput = h("input", { type: "file", accept: ".csv,.txt,.tsv,text/csv,text/plain", style: "display:none", onchange: async (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; input = decodeBytes(await f.arrayBuffer()).text.replace(/^\uFEFF/, ""); ta.value = input; inputChanged(); status.show(`✓ Opened ${f.name}`, { ttl: 2500 }); } });
  put(inputEl, h("div", { class: "head" }, h("span", { class: "label" }, "Input"), h("span", { class: "spacer" }), h("button", { class: "btn", onclick: () => fileInput.click() }, "Open CSV file…"), fileInput), ta, inInfo);
  function inputChanged() {
    const col0 = steps.find((s) => s.type === "column"), tb = csvTable(input, col0 && col0.header, col0 && col0.col);
    const key = tb.head.join("\u0000") + (tb.header ? "" : "\u0001");
    if (key !== headKey) {
      headKey = key; const hd = tb.head.filter(Boolean), col = col0;
      if (col && (!col.col || !hd.some((x) => x.toLowerCase() === col.col.toLowerCase())) && hd.length === 1) { col.col = hd[0]; edited = true; }   // only one column to choose from
      drawSteps(); drawSavedSoft();
    } else recompute();
    inInfo.textContent = !input.trim() ? "Paste a CSV or list above, or open a file, to see the result." : tb.head.length > 1 ? `${plural(tb.data.length, "data row")}, ${plural(tb.head.length, "column")}${tb.header ? "" : ", no header row"}` : `${plural(tb.data.length, "line")}${tb.header ? ", first line is the heading" : ""}`;
  }

  // ---- saved workflows ----
  function choose(name) {
    const w = flows.find((x) => x.name === name); pick = w ? w.name : ""; form = null;
    if (w) { steps = clone(w.steps); desc = w.description || ""; edited = true; }
    drawSaved(); drawSteps();
  }
  const dirty = () => { const cur = flows.find((w) => w.name === pick); if (!cur) return false; const now = cleanWorkflows([{ name: cur.name, description: desc, steps }])[0]; const nocol = (l) => JSON.stringify((l || []).map((x) => (x.type === "column" ? { ...x, col: "" } : x)));   // choosing a column for your data is not an edit
    return nocol(now?.steps) !== nocol(cur.steps) || (now?.description || "") !== (cur.description || ""); };
  const descIn = h("textarea", { rows: 2, class: "grow wfdesc", maxlength: MAX_DESCRIPTION, placeholder: "What this workflow is for (optional)", "aria-label": "Description", oninput: (e) => { desc = e.target.value; edited = true; drawSavedSoft(); } });
  // The less used actions (rename, delete, import, export) live in a "⋯" menu.
  function moreMenu(items) {
    const menu = h("div", { class: "menu emenu", role: "menu", hidden: true, style: "left:auto;right:0" });
    const btn = h("button", { type: "button", class: "btn", "aria-haspopup": "menu", "aria-expanded": "false", "aria-label": "More actions", title: "Rename, delete, import and export" }, "⋯");
    const wrap = h("span", { class: "mwrap" }, btn, menu);
    const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); document.removeEventListener("click", away, true); };
    const away = (e) => { if (!wrap.contains(e.target)) close(); };
    btn.onclick = () => { if (!menu.hidden) { close(); return; } menu.hidden = false; btn.setAttribute("aria-expanded", "true"); document.addEventListener("click", away, true); menu.querySelector("button:not([disabled])")?.focus(); };
    wrap.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !menu.hidden) { e.stopPropagation(); close(); btn.focus(); }
      else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !menu.hidden) { const bs = [...menu.querySelectorAll("button:not([disabled])")], i = bs.indexOf(document.activeElement); bs[(i + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length].focus(); e.preventDefault(); }
    });
    for (const it of items) { if (!it) { menu.append(h("div", { class: "sep" })); continue; } const [l, off, fn] = it; menu.append(h("button", { type: "button", role: "menuitem", disabled: off, onclick: () => { close(); btn.focus(); fn(); } }, h("span", {}, l))); }
    return wrap;
  }
  function drawSaved() {
    if (document.activeElement !== descIn) descIn.value = desc;
    const cur = flows.find((w) => w.name === pick), can = !!cleanWorkflows([{ name: "x", steps }]).length;
    const unsaved = () => dirty() || (!cur && edited && steps.length > 0);
    const pickSel = h("select", { "aria-label": "Saved workflow", onchange: (e) => { const v = e.target.value; if (v !== pick && unsaved()) { pending = v; drawSaved(); } else choose(v); } },
      [h("option", { value: "" }, flows.length ? "Choose a workflow…" : "None saved yet"), ...flows.map((w) => { const o = h("option", { value: w.name, title: w.description || null }, w.name); if (w.name === pick) o.selected = true; return o; })]);
    const changed = dirty(); savedDirty = changed;
    put(savedEl, h("div", { class: "line" }, h("span", { class: "hint ctll" }, "Workflow"), pickSel,
      h("button", { class: "btn", disabled: !can, onclick: () => { form = { mode: "save", replace: false }; drawForm(); formEl.querySelector("input")?.focus(); } }, "Save as…"),
      cur ? h("button", { class: "btn" + (changed ? " pri" : ""), disabled: !can || !changed, title: "Overwrite this saved workflow with the steps below", onclick: async () => { const i = flows.indexOf(cur); flows[i] = cleanWorkflows([{ name: cur.name, description: desc, steps }])[0]; await store(); drawSaved(); status.show(`✓ Updated "${cur.name}"`, { ttl: 3000 }); } }, "Update") : null,
      moreMenu([
        ["Rename…", !cur, () => { form = { mode: "rename", replace: false }; drawForm(); formEl.querySelector("input")?.focus(); }],
        ["Delete", !cur, async () => { flows = flows.filter((w) => w !== cur); pick = ""; form = null; edited = false; await store(); drawSaved(); status.show(`Deleted "${cur.name}"`, { ttl: 3000 }); }],
        null,
        ["Import from file…", false, () => importInput.click()],
        ["Export this workflow", !cur, () => exportFile([cur], cur && cur.name)],
        ["Export all workflows", !flows.length, () => exportFile(flows, "all")]]),
      changed ? h("span", { class: "hint" }, "Changed since saved") : null),
      pending !== null ? h("div", { class: "line wfwarn", role: "alert" }, h("span", {}, cur ? `Unsaved changes to "${cur.name}".` : "Your steps aren't saved."),
        cur && can ? h("button", { class: "btn pri", onclick: async () => { const i = flows.indexOf(cur); flows[i] = cleanWorkflows([{ name: cur.name, description: desc, steps }])[0]; await store(); const v = pending; pending = null; choose(v); } }, "Update and switch") : null,
        h("button", { class: "btn", onclick: () => { const v = pending; pending = null; edited = false; choose(v); } }, "Discard"),
        h("button", { class: "btn", onclick: () => { pending = null; drawSaved(); } }, "Cancel")) : null,
      h("div", { class: "line wfdl" }, h("span", { class: "hint ctll" }, "Description"), descIn), importInput);
    drawForm();
  }
  const importInput = h("input", { type: "file", accept: ".json,application/json", style: "display:none", onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    const r = parseWorkflowsFile(await f.text());
    if (!r.ok) { status.show(r.error, { kind: "bad", ttl: 5000 }); return; }
    const m = importWorkflows(flows, r.list, new Date().toLocaleDateString("en-CA"));
    if (m.added) { flows = m.list; await store(); drawSaved(); }
    const bits = [m.renamed ? `${m.renamed} renamed because the name was taken` : "", m.same ? `${plural(m.same, "identical one")} skipped` : "", m.overLimit ? `${m.overLimit} over the limit of ${MAX_WORKFLOWS} skipped` : ""].filter(Boolean);
    status.show(m.added ? `✓ Added ${plural(m.added, "workflow")}${bits.length ? ` (${bits.join(", ")})` : ""}` : `Nothing added${bits.length ? ` (${bits.join(", ")})` : ""}`, { kind: m.added ? "ok" : "neu", ttl: 6000 });
  } });
  function exportFile(list, label) {
    const a = h("a", { href: URL.createObjectURL(new Blob([buildWorkflowsFile(list)], { type: "application/json" })), download: label === "all" ? "iam-toolkit-workflows.json" : `iam-toolkit-workflow-${String(label).replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "workflow"}.json` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    status.show(`✓ Exported ${plural(list.length, "workflow")}`, { ttl: 3000 });
  }
  function drawForm() {
    if (!form) { put(formEl); return; }
    const cur = flows.find((w) => w.name === pick), rename = form.mode === "rename";
    const name = h("input", { type: "text", maxlength: 40, "aria-label": "Name", placeholder: "Name, e.g. Task users → SQL", value: rename && cur ? cur.name : "", style: "min-width:240px" });
    const note = h("span", { class: "hint" }), go = h("button", { class: "btn pri" }, rename ? "Rename" : "Save");
    const done = async () => {
      const nm = cleanWorkflowName(name.value); if (!nm) { note.textContent = "Give it a name."; return; }
      const clash = flows.find((w) => w.name.toLowerCase() === nm.toLowerCase() && w !== (rename ? cur : null));
      if (clash && !form.replace) { form.replace = true; go.textContent = `Replace "${clash.name}"`; note.textContent = "That name is already used."; return; }
      if (!clash && !rename && flows.length >= MAX_WORKFLOWS) { note.textContent = `You can keep up to ${MAX_WORKFLOWS}. Delete one first.`; return; }
      flows = flows.filter((w) => w !== clash);
      if (rename) flows[flows.indexOf(cur)] = { ...cur, name: nm }; else flows.push(cleanWorkflows([{ name: nm, description: desc, steps }])[0]);
      pick = nm; form = null; await store(); drawSaved(); status.show(`✓ Saved "${nm}"`, { ttl: 3000 });
    };
    go.onclick = done; name.onkeydown = (e) => { if (e.key === "Enter") done(); else if (e.key === "Escape") { form = null; drawForm(); } };
    name.oninput = () => { if (form.replace) { form.replace = false; go.textContent = rename ? "Rename" : "Save"; note.textContent = ""; } };
    put(formEl, h("div", { class: "line" }, name, go, h("button", { class: "btn", onclick: () => { form = null; drawForm(); } }, "Cancel"), note));
  }

  // ---- steps ----
  const touch = () => { edited = true; recompute(); drawSavedSoft(); };
  const drawSavedSoft = () => { const was = dirty(); if (was !== savedDirty) { savedDirty = was; drawSaved(); } };
  function addStep(type) {
    if (steps.length >= MAX_STEPS) { status.show(`A workflow can have up to ${MAX_STEPS} steps.`, { kind: "bad", ttl: 3500 }); return; }
    const fin = FINAL_TYPES.includes(type);
    if (type === "column" && steps.some((s) => s.type === "column")) { status.show(`There is already a ${STEP_TYPES[type].title} step.`, { kind: "bad", ttl: 3500 }); return; }
    if (fin && steps.some((s) => FINAL_TYPES.includes(s.type))) { status.show("A workflow can have one format step, and it goes last.", { kind: "bad", ttl: 3500 }); return; }
    const s = STEP_TYPES[type].make();
    if (type === "column") steps.unshift(s);
    else if (!fin && steps.length && FINAL_TYPES.includes(steps[steps.length - 1].type)) steps.splice(steps.length - 1, 0, s);
    else steps.push(s);
    edited = true; drawSteps(); drawSavedSoft();
  }
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= steps.length) return; [steps[i], steps[j]] = [steps[j], steps[i]]; edited = true; drawSteps(); drawSavedSoft(); };
  const removeAt = (i) => { steps.splice(i, 1); edited = true; drawSteps(); drawSavedSoft(); };
  const text = (value, ph, label, cb, cls = "grow mono") => h("input", { type: "text", class: cls, value, placeholder: ph, "aria-label": label, spellcheck: "false", oninput: (e) => cb(e.target.value) });

  function controls(s) {
    switch (s.type) {
      case "column": {
        const tb = csvTable(input, s.header, s.col), hd = tb.head.filter(Boolean), has = hd.some((x) => x.toLowerCase() === s.col.toLowerCase());
        const opts = [["", hd.length ? "Choose a column…" : "Paste a CSV first"], ...hd.map((x) => [x, x]), ...(s.col && !has ? [[s.col, `${s.col} (not in this CSV)`]] : [])];
        return [h("div", { class: "line" }, h("span", { class: "hint" }, "Column"), sel(opts, s.col, (v) => { s.col = v; touch(); }, "Column"), h("span", { class: "spacer" }),
          chip("First row is headings", tb.header, (v) => { s.header = v ? "yes" : "no"; s.col = ""; headKey = ""; touch(); inputChanged(); }, { title: "On for a CSV with a heading row. Off for a plain list, where every line is a value. Automatic until you click it." }))];
      }
      case "split": return [h("div", { class: "line", style: "flex-wrap:wrap" }, ...SEPARATORS.map(([k, l]) => chip(l, s[k], (v) => { s[k] = v; touch(); })), h("span", { class: "hint" }, "Other"), text(s.other, "e.g. |", "Other separator", (v) => { s.other = v; touch(); }, "othersep"))];
      case "replace": {
        const f = text(s.find, "Find", "Find", (v) => { s.find = v; touch(); }), r = text(s.repl, "Replace with (empty removes the match)", "Replace with", (v) => { s.repl = v; touch(); });
        const re = chip("Regex", s.regex, (v) => { s.regex = v; touch(); }, { title: "Use a pattern, with (…) groups you can put back as $1, $2 and so on" }), ic = chip("Ignore case", s.ic, (v) => { s.ic = v; touch(); });
        const use = h("select", { "aria-label": "Use a saved find and replace", onchange: (e) => { const p = findSaved.find((x) => x.name === e.target.value); e.target.value = ""; if (!p) return; Object.assign(s, { find: p.find, repl: p.repl, regex: p.regex, ic: p.ic }); f.value = p.find; r.value = p.repl; re.setOn(p.regex); ic.setOn(p.ic); touch(); } },
          [h("option", { value: "" }, findSaved.length ? "Use a saved find and replace…" : "No saved find and replace"), ...findSaved.map((p) => h("option", { value: p.name }, p.name))]);
        return [h("div", { class: "line" }, f, h("span", { class: "hint" }, "→"), r), h("div", { class: "line" }, re, ic, h("span", { class: "spacer" }), use)];
      }
      case "clean": return [h("div", { class: "line", style: "flex-wrap:wrap" }, chip("Trim spaces", s.trim, (v) => { s.trim = v; touch(); }), chip("Remove blank items", s.blanks, (v) => { s.blanks = v; touch(); }), chip("Remove duplicates", s.dedupe, (v) => { s.dedupe = v; touch(); }), chip("Ignore case", s.ic, (v) => { s.ic = v; touch(); }, { title: "For finding duplicates" }))];
      case "extract": {
        const pat = text(s.pattern, "Pattern, e.g. S\\d+  (a (group) keeps just the group)", "Pattern", (v) => { s.pattern = v; touch(); });
        const ic = chip("Ignore case", s.ic, (v) => { s.ic = v; touch(); });
        return [h("div", { class: "line" }, sel(EXTRACTS, s.kind, (v) => { s.kind = v; edited = true; drawSteps(); drawSavedSoft(); }, "What to extract"), ...(s.kind === "custom" ? [pat, ic] : []))];
      }
      case "affix": return [h("div", { class: "line" }, h("span", { class: "hint" }, "Before"), text(s.prefix, "(nothing)", "Text before", (v) => { s.prefix = v; touch(); }), h("span", { class: "hint" }, "After"), text(s.suffix, "e.g. @example.com", "Text after", (v) => { s.suffix = v; touch(); }))];
      case "format": {
        const custom = s.kind === "custom";
        return [h("div", { class: "line", style: "flex-wrap:wrap" }, sel(FORMATS, s.kind, (v) => { s.kind = v; edited = true; drawSteps(); drawSavedSoft(); }, "Format"), chip("One per line", s.multiline, (v) => { s.multiline = v; touch(); }), chip("Remove duplicates", s.dedupe, (v) => { s.dedupe = v; touch(); })),
          ...(custom ? [h("div", { class: "line" }, h("span", { class: "hint" }, "Start with"), text(s.before, "e.g. userPrincipalName in (", "Start with", (v) => { s.before = v; touch(); }), h("span", { class: "hint" }, "End with"), text(s.after, "e.g. )", "End with", (v) => { s.after = v; touch(); })),
            h("div", { class: "line" }, h("span", { class: "hint" }, "Between items"), text(s.sep, ",", "Between items", (v) => { s.sep = v; touch(); }, "othersep"), h("span", { class: "hint" }, "Quote each with"), text(s.quote, "none", "Quote each item with", (v) => { s.quote = v; touch(); }, "othersep"))] : [])];
      }
      case "sort": return [h("div", { class: "line" }, sel(SORTS, s.mode, (v) => { s.mode = v; touch(); }, "Sort order"))];
      case "case": return [h("div", { class: "line" }, sel(CASES, s.mode, (v) => { s.mode = v; touch(); }, "Case"))];
      case "compare": {
        const box = h("textarea", { rows: 3, style: "width:100%;box-sizing:border-box", spellcheck: "false", placeholder: "Paste the list to compare with, one item per line", "aria-label": "List to compare with", oninput: (e) => { s.list = e.target.value; touch(); } }, s.list);
        return [h("div", { class: "line" }, h("span", { class: "hint" }, "Keep"), sel(COMPARES, s.kind, (v) => { s.kind = v; touch(); }, "What to keep"), chip("Ignore case", s.ic, (v) => { s.ic = v; touch(); })), box];
      }
      case "sql": return [h("div", { class: "line", style: "flex-wrap:wrap" }, chip("Quote values", s.quote, (v) => { s.quote = v; touch(); }), chip("Brackets", s.brackets, (v) => { s.brackets = v; touch(); }), chip("One per line", s.multiline, (v) => { s.multiline = v; touch(); }), chip("Remove duplicates", s.dedupe, (v) => { s.dedupe = v; touch(); }),
        h("span", { class: "hint", style: "margin-left:8px" }, "Split every"), sel(CHUNKS.map((n) => [n, n ? n.toLocaleString("en-AU") : "no split"]), s.chunk, (v) => { s.chunk = +v; touch(); }, "Split every"), h("span", { class: "hint" }, "values"))];
    }
    return [];
  }
  function drawSteps() {
    cards = steps.map((s, i) => {
      const info = h("div", { class: "hint wfinfo" }), err = h("div", { class: "chk bad", hidden: true });
      const bar = (label, txt, fn, off) => h("button", { class: "btn wfbtn", type: "button", "aria-label": label, title: label, disabled: off, onclick: fn }, txt);
      const el = h("div", { class: "wfstep" },
        h("div", { class: "line", style: "margin-top:0" }, h("span", { class: "wfnum" }, String(i + 1)), h("b", {}, STEP_TYPES[s.type].title), h("span", { class: "spacer" }),
          bar("Move up", "↑", () => move(i, -1), i === 0), bar("Move down", "↓", () => move(i, 1), i === steps.length - 1), bar("Remove this step", "✕", () => removeAt(i), false)),
        ...controls(s), info, err);
      return { el, info, err };
    });
    const opts = STEP_ORDER.filter((t) => !(t === "column" && steps.some((s) => s.type === t)) && !(FINAL_TYPES.includes(t) && steps.some((s) => FINAL_TYPES.includes(s.type))));
    const add = h("select", { "aria-label": "Add a step", onchange: (e) => { const t = e.target.value; e.target.value = ""; if (t) addStep(t); } },
      [h("option", { value: "" }, steps.length ? "Add a step…" : "Add the first step…"), ...opts.map((t) => h("option", { value: t, title: STEP_TYPES[t].hint }, STEP_TYPES[t].title))]);
    put(stepsEl, cards.length ? cards.map((c) => c.el) : h("div", { class: "hint", style: "margin-top:8px" }, "No steps yet. Choose a saved workflow above or add a step."));
    put(addEl, add, h("span", { class: "hint" }, steps.length >= MAX_STEPS ? `Up to ${MAX_STEPS} steps.` : ""));
    recompute();
  }

  // ---- result ----
  const out = h("textarea", { rows: 4, readonly: true, style: "width:100%;box-sizing:border-box;margin-top:5px", spellcheck: "false", placeholder: "The result appears here" });
  const resNote = h("span", { class: "hint" });
  let current = { result: "", asSql: false };
  const sendBtn = h("button", { class: "btn", title: "Put the result into List A in the Lists tool", onclick: () => { if (!current.result) return; send("lists-a", current.result); location.hash = "tools-lists"; } }, "Send to Lists");
  put(resultEl, h("div", { class: "head" }, h("span", { class: "label" }, "Result"), resNote, h("span", { class: "spacer" }), sendBtn, copyButton(status, () => current.result, { title: "Copy the result", what: "the result" })), out);
  function recompute() {
    const r = runWorkflow(steps, input); current = r;
    let wait = r.failedAt !== null ? r.failedAt : -1;
    cards.forEach((c, i) => {
      const st = r.stages[i];
      if (st && !st.error && steps[i].type === "column" && st.note && wait < 0) wait = i;
      else if (wait >= 0 && i > wait) { c.err.hidden = true; c.info.textContent = `Waiting for step ${wait + 1}`; c.el.classList.add("wfwait"); return; }
      c.el.classList.remove("wfwait");
      c.err.hidden = !(st && st.error); c.err.textContent = st && st.error ? st.error : "";
      c.info.textContent = !st || st.error ? "" : st.note ? st.note : `${plural(st.count, "value")}${st.noHeader ? " (no header row)" : ""}${st.sample ? (st.sample[0] != null ? `. Example: ${clip(st.sample[0])}  →  ${clip(st.sample[1]) || "(empty)"}` : `. First: ${clip(st.sample[1])}`) : ""}`;
    });
    out.value = r.result; out.rows = Math.min(12, Math.max(4, r.result.split("\n").length));
    resNote.textContent = steps.length ? (r.asSql ? `${plural(r.count, "value")} formatted` : plural(r.count, "item")) : "";
    sendBtn.disabled = !r.result || r.asSql;
  }

  put(flowEl, h("div", { class: "head" }, h("span", { class: "label" }, "Workflow"), h("span", { class: "spacer" }), h("span", { class: "hint" }, "Steps run top to bottom")), savedEl, formEl, stepsEl, addEl);
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, h("button", { class: "btn", onclick: () => { input = ""; ta.value = ""; inputChanged(); } }, "Clear input"), status.el);
  root.append(inputEl, resultEl, flowEl, h("div", { class: "hint", style: "margin:4px 2px" }, "What you paste stays in this window and is never stored or sent anywhere. Only saved workflows (their steps and settings) are kept in this browser."));
  drawSaved(); drawSteps(); choose(flows[0] ? flows[0].name : ""); load();
  receive("workflows-input", (t) => { input = t; ta.value = t; inputChanged(); });
  return root;
}
