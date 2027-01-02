import { createStatus, copyButton } from "./status.js";
import { chip as toggleChip, segmented } from "./chips.js";
import { chip } from "./chips.js";
import { moreMenu } from "./moremenu.js";
import { receive } from "./handoff.js";
import { outputBar } from "./outputbar.js";
import { h, exampleChips } from "./builder.js";
import { highlightJson } from "./highlight.js";
import { splitItems, compareLists, LINE_TOOLS, listStats, sqlList } from "./lib/lists.js";
import { replaceLines, cleanFindPresets, cleanPresetName, STARTER_PRESETS, MAX_FIND_PRESETS } from "./lib/findreplace.js";
import { b64Encode, b64Decode, urlEncode, urlDecode } from "./lib/encode.js";
import { diffLines, collapseContext } from "./lib/diff.js";
import { formatJson, minifyJson, parseJson, jsonStats } from "./lib/jsonfmt.js";

const put = (el, ...k) => el.replaceChildren(...k.flat().filter((x) => x != null && x !== false));
const sel = (opts, v, cb, cls = "") => h("select", { class: cls, onchange: (e) => cb(e.target.value) },
  opts.map((o) => { const [val, l] = Array.isArray(o) ? o : [o, o]; const el = h("option", { value: val }, l); if (String(val) === String(v)) el.selected = true; return el; }));
const area = (ph, rows, cb, extra = {}) => h("textarea", { rows, style: "width:100%;box-sizing:border-box;margin-top:5px", spellcheck: "false", placeholder: ph, oninput: (e) => cb(e.target.value), ...extra });
// An on/off option for an output: a chip (lit when on). title explains it; checks() lays a few of them in a row.
const check = (text, on, cb, title = "") => toggleChip(text, on, cb, title ? { title } : {});
const checks = (...chips) => h("div", { class: "line", style: "margin-top:8px" }, ...chips);

// ---------------- List editor ----------------
export function createListsView() {
  let a = "", ignoreCase = true, splitOn = { comma: false, semi: false, tab: false, space: false, other: false }, splitOther = "", history = [];
  // Edit: "list" changes the list itself; "output" leaves the list alone and chains each edit from the Output (editText, with the steps so far in steps).
  let target = "list", original = "", fmt = "plain", editText = null, steps = [], chain = true, last = "";
  let sq = { quote: true, brackets: true, multiline: false, chunk: 0 };
  let outText = "", outPlain = "";   // outText is what Copy, Download and Send to use; outPlain is the list before formatting
  const status = createStatus();
  const root = h("div"), inputsEl = h("div", { class: "panel" }), outEl = h("div", { class: "panel" }), frEl = h("div", { class: "panel" });
  const outArea = h("textarea", { rows: 4, readonly: true, style: "width:100%;box-sizing:border-box;margin-top:5px", spellcheck: "false", placeholder: "The output appears here" });
  const outNote = h("span", { class: "hint" }), outMsg = h("div", { class: "hint", style: "margin-top:6px" });
  const statsA = h("div", { class: "hint" });
  const taA = area("One item per line (e.g. UPNs, group names, IDs)", 6, (v) => { a = v; original = v; editText = null; steps = []; last = ""; update(); drawTools(); });
  const stat = (t) => { const s = listStats(t, { ignoreCase, splitOn: splitList() }); return s.total ? `${s.total} item${s.total === 1 ? "" : "s"}, ${s.unique} unique${s.duplicates ? `, ${s.duplicates} duplicate${s.duplicates === 1 ? "" : "s"}` : ""}` : " "; };
  const plural = (n, w) => `${n.toLocaleString("en-AU")} ${w}${n === 1 ? "" : "s"}`;
  const MAX_UNDO = 10, snapshot = () => { history.push({ a, ta: taA.value, editText, steps: [...steps], original, last }); if (history.length > MAX_UNDO) history.shift(); };
  const showsEdit = () => target === "output" && editText != null;
  const srcText = () => (showsEdit() && chain ? editText : taA.value);

  // The text the Output is showing, before any formatting.
  function plainOf() {
    if (showsEdit()) return editText || "";
    return splitItems(a, { splitOn: splitList() }).join("\n");
  }
  function drawOut() {
    outPlain = plainOf();
    let note, msg;
    if (fmt === "sql") { const q = sqlList(outPlain, { quote: sq.quote, brackets: sq.brackets, multiline: sq.multiline, chunk: sq.chunk, ignoreCase }); outText = q.text; note = q.count ? `${plural(q.count, "value")}${q.lists > 1 ? ` in ${q.lists} lists` : ""}, duplicates removed` : ""; }
    else { outText = outPlain; const n = outPlain.split("\n").filter((x) => x.trim()).length; note = n ? plural(n, "item") : ""; }
    if (showsEdit()) msg = `${steps.join(", then ")}. Your list is unchanged.${chain ? " The next edit continues from this result." : ""}`;
    else msg = "The list as it is now. It updates as you type.";
    outArea.value = outText; outArea.rows = Math.min(10, Math.max(3, outText.split("\n").length));
    outNote.textContent = note; outMsg.textContent = msg;
  }
  // The controls above and below the Output text. Redrawn when something they show changes.
  function drawOutCtl() {
    drawOut();
    const useAs = h("button", { class: "btn", title: "Put this result into the list (Undo last brings the old list back)", onclick: () => {
      if (editText == null) return;
      snapshot(); taA.value = editText; a = editText; editText = null; steps = []; last = "";
      status.show("✓ Result put in the list", { ttl: 3000 }); update(); drawTools();
    } }, "Use as list");
    const fmtSeg = segmented([["plain", "Plain list"], ["sql", "SQL list"]], fmt, (id) => { fmt = id; drawOutCtl(); }, "Format");
    put(outEl,
      outputBar({ label: "Output", note: outNote, lead: showsEdit() ? [useAs] : [], get: () => outText, filename: "list-output.txt", self: "tools-list-editor", status, what: "the output", copyTitle: "Copy the output" }),
      h("div", { class: "line", style: "margin-top:6px" }, h("span", { class: "hint" }, "Format"), fmtSeg),
      ...(fmt === "sql" ? [h("div", { class: "line", style: "margin-top:6px;flex-wrap:wrap" },
        chip("Quote values", sq.quote, (v) => { sq.quote = v; drawOut(); }), chip("Brackets", sq.brackets, (v) => { sq.brackets = v; drawOut(); }), chip("One per line", sq.multiline, (v) => { sq.multiline = v; drawOut(); }),
        h("span", { class: "hint" }, "Split every"), sel([[0, "no split"], [500, "500"], [1000, "1,000"]], sq.chunk, (v) => { sq.chunk = +v; drawOut(); }), h("span", { class: "hint" }, "values"))] : []),
      outMsg, outArea);
  }
  function update() { statsA.textContent = stat(a); if (typeof drawFrInfo === "function" && frGo) drawFrInfo(); if (outEl.firstChild || true) drawOutCtl(); }

  const SEPS = [["comma", "Comma", ","], ["semi", "Semicolon", ";"], ["tab", "Tab", "\t"], ["space", "Space", " "]];
  const splitList = () => [...SEPS.filter(([k]) => splitOn[k]).map(([, , c]) => c), ...(splitOn.other && splitOther ? [splitOther] : [])];
  const optsEl = h("div", { class: "optrows" });
  function drawOpts() {
    const chip = (label, on, cb, extra = {}) => h("button", { type: "button", class: "pill" + (on ? " on" : ""), "aria-pressed": String(on), onclick: cb, ...extra }, label);
    const other = h("input", { type: "text", class: "othersep", value: splitOther, placeholder: "e.g. |", maxlength: 5, spellcheck: "false", "aria-label": "Other separator", oninput: (e) => { splitOther = e.target.value; update(); } });
    put(optsEl,
      h("div", { class: "srow2" }, h("div", { class: "ost inl", title: "UPNs and emails aren't case-sensitive. Find and replace has its own Ignore case switch." }, h("b", {}, "Matching"), h("span", { class: "sub" }, "How duplicates are matched")), h("div", { class: "chiprow" }, chip("Ignore case", ignoreCase, () => { ignoreCase = !ignoreCase; update(); drawOpts(); }))),
      h("div", { class: "srow2 splitrow" }, h("div", { class: "ost inl", title: "Lines are always split on new lines. These add other separators, for pasted text." }, h("b", {}, "Also split on")),
        h("div", { class: "chiprow" },
          SEPS.map(([k, l]) => chip(l, splitOn[k], () => { splitOn[k] = !splitOn[k]; update(); drawOpts(); })),
          chip("Other…", splitOn.other, () => { splitOn.other = !splitOn.other; update(); drawOpts(); if (splitOn.other) optsEl.querySelector(".othersep")?.focus(); }),
          splitOn.other ? other : null)));
  }
  drawOpts();

  inputsEl.append(
    h("div", { class: "label" }, "List"), taA, statsA,
    optsEl);

  // An edit goes straight into the list (Edit: List) or into the Output, chained from the last result (Edit: Output).
  const apply = (fn, desc) => () => {
    snapshot();
    if (target === "list") { a = fn(taA.value); taA.value = a; editText = null; steps = []; last = desc; }
    else { editText = fn(srcText()); steps = chain ? [...steps, desc] : [desc]; }
    update(); drawTools();
    if (target === "output") { try { outEl.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch {} }
  };
  const restore = (h0) => { a = h0.a; taA.value = h0.ta; editText = h0.editText; steps = h0.steps; original = h0.original; last = h0.last; update(); drawTools(); };
  const undoBtn = h("button", { class: "btn", disabled: true, onclick: () => { const h0 = history.pop(); if (h0) restore(h0); } }, "Undo last");
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, undoBtn,
    h("button", { class: "btn", onclick: () => { snapshot(); a = ""; original = ""; taA.value = ""; editText = null; steps = []; last = ""; update(); drawTools(); } }, "Clear"),
    status.el);
  const resetBtn = h("button", { class: "btn", title: "Put back what you last typed or pasted", onclick: () => { snapshot(); a = original; taA.value = original; last = ""; update(); drawTools(); } }, "Reset");
  const againBtn = h("button", { class: "btn", title: "Clear the Output so the next edit starts from the list again", onclick: () => { snapshot(); editText = null; steps = []; update(); drawTools(); } }, "Start again");
  function drawTools() {
    undoBtn.disabled = !history.length;
    resetBtn.hidden = target !== "list"; resetBtn.disabled = taA.value === original;
    againBtn.hidden = target !== "output" || !chain; againBtn.disabled = editText == null;
    chainChip.hidden = target !== "output";
    drawChain();
    frGo.textContent = target === "list" ? "Replace all → list" : "Replace all → Output";
    drawFrInfo();
  }

  // ---- menu buttons (Sort, Case, Clean up) ----
  const openMenus = new Set();
  const closeMenus = () => { for (const c of [...openMenus]) c(); };
  document.addEventListener("click", (e) => { for (const c of [...openMenus]) if (!c.wrap.contains(e.target)) c(); });
  // groups: [{ head?, items: [[label, example, fn]] }]
  function menuBtn(label, groups, title) {
    const menu = h("div", { class: "menu emenu", role: "menu", hidden: true });
    const btn = h("button", { type: "button", class: "btn", "aria-haspopup": "menu", "aria-expanded": "false", title: title || "" }, label + " ▾");
    const wrap = h("span", { class: "mwrap" }, btn, menu);
    const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); openMenus.delete(close); };
    close.wrap = wrap;
    const open = () => { closeMenus(); menu.hidden = false; btn.setAttribute("aria-expanded", "true"); openMenus.add(close); menu.querySelector("button")?.focus(); };
    btn.onclick = () => (menu.hidden ? open() : close());
    wrap.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !menu.hidden) { e.stopPropagation(); close(); btn.focus(); }
      else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !menu.hidden) { const bs = [...menu.querySelectorAll("button")], i = bs.indexOf(document.activeElement); bs[(i + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length].focus(); e.preventDefault(); }
    });
    groups.forEach((g, gi) => {
      if (gi && !g.head) menu.append(h("div", { class: "sep" }));
      if (g.head) menu.append(h("div", { class: "mhd" }, g.head));
      for (const [l, ex, fn] of g.items) menu.append(h("button", { type: "button", role: "menuitem", onclick: () => { close(); btn.focus(); apply(fn, `${label}: ${l}`)(); } }, h("span", {}, l), ex ? h("span", { class: "ex" }, ex) : null));
    });
    return wrap;
  }
  const T_ = LINE_TOOLS;
  // Where an edit reads from: a list, or the Output (so edits chain: sort, then change case, then remove duplicates).
  const chainChip = chip("Chain edits", true, (v) => { chain = v; update(); drawTools(); }, { title: "On: each edit continues from the Output. Off: each edit starts from the list and replaces the Output." });
  chainChip.hidden = true;
  const routeRow = h("div", { class: "line", title: "Works on every line. Change the list: the list itself changes (Reset and Undo last bring it back). Keep the list: your list is left alone and the result shows in the Output." },
    h("span", { class: "hint" }, "Edit"),
    segmented([["list", "Change the list", "Each edit changes the list box itself. Reset and Undo last bring the old list back."], ["output", "Keep the list", "Your list stays as it is. Each edit puts its result in the Output below, so you can compare it with the original. With Chain edits on, each edit builds on the last result."]], target, (v) => { target = v; update(); drawTools(); }, "Edit"),
    chainChip, h("span", { class: "spacer" }), resetBtn);
  // A line that says what the Output is made of: List → step → step → Output.
  const chainEl = h("div", { class: "line chainline", "aria-live": "polite" });
  function drawChain() {
    const tag = (t, cls = "") => h("span", { class: "stag " + cls }, t), arrow = () => h("span", { class: "hint" }, "→");
    const list = target === "list" ? (last ? [tag("List"), arrow(), tag(last, "on"), arrow(), tag("List")] : []) : [tag("List"), arrow(), ...(steps.length ? steps.flatMap((t) => [tag(t, "on"), arrow()]) : []), tag("Output")];
    chainEl.hidden = !list.length;
    chainEl.replaceChildren(...list, ...(target === "output" && chain ? [h("span", { class: "spacer" }), againBtn] : []));
  }
  const editRow = h("div", { class: "line" },
    menuBtn("Sort", [{ items: [["A → Z", "a b c", T_.sortAsc], ["Z → A", "c b a", T_.sortDesc], ["Reverse order", "", T_.reverse]] }, { items: [["Low → High", "2 10 100", T_.sortNum], ["High → Low", "100 10 2", T_.sortNumDesc]] }, { items: [["By length", "a bb ccc", T_.sortLen]] }]),
    menuBtn("Case", [
      { head: "Text", items: [["lowercase", "alicia turner", T_.lower], ["UPPERCASE", "ALICIA TURNER", T_.upper], ["Title Case", "Alicia Turner", T_.title], ["Sentence case", "Alicia turner", T_.sentence]] },
      { head: "Identifiers", items: [["snake_case", "alicia_turner", T_.snake], ["kebab-case", "alicia-turner", T_.kebab], ["camelCase", "aliciaTurner", T_.camel], ["PascalCase", "AliciaTurner", T_.pascal], ["UPPER_SNAKE", "ALICIA_TURNER", T_.upperSnake]] }]),
    menuBtn("Clean up", [{ items: [["Trim spaces", "", T_.trim], ["Remove blank lines", "", T_.removeBlank]] }]),
    h("button", { class: "btn", onclick: apply((t) => LINE_TOOLS.dedupe(t, { ignoreCase }), "Removed duplicates") }, "Remove duplicates"));

  // ---- find and replace, with saved presets ----
  let fr = { find: "", repl: "", regex: false, ic: false }, presets = cleanFindPresets(STARTER_PRESETS), presetPick = "", frForm = null;
  const frInfo = h("div", { class: "hint", style: "min-height:0;margin:2px 0" }), frErr = h("div", { class: "err", hidden: true });
    const frFind = h("input", { type: "text", class: "grow mono", placeholder: "Find", "aria-label": "Find", spellcheck: "false", oninput: (e) => { fr.find = e.target.value; drawFrInfo(); } });
  const frRepl = h("input", { type: "text", class: "grow mono", placeholder: "Replace with", title: "Leave this empty to delete the match", "aria-label": "Replace with", spellcheck: "false", oninput: (e) => { fr.repl = e.target.value; drawFrInfo(); } });
  const frRe = chip("Regex", false, (v) => { fr.regex = v; drawFrInfo(); }, { title: "Use a pattern, with (…) groups you can put back as $1, $2 and so on" }), frIc = chip("Ignore case", false, (v) => { fr.ic = v; drawFrInfo(); }, { title: "Applies to Find only. Comparing lists has its own Ignore case switch." });
  const frOpts = () => ({ find: fr.find, repl: fr.repl, regex: fr.regex, ignoreCase: fr.ic });
  const frRun = () => replaceLines(srcText(), frOpts());
  const frGo = h("button", { class: "btn pri", onclick: () => { const r = frRun(); const n = r.lines || 0; if (r.error || !n) return; apply((t) => replaceLines(t, frOpts()).text, `Replaced ${plural(n, "line")}`)(); } }, "Replace all → list");
  const frPresetEl = h("div");
  function drawFrInfo() {
    const r = frRun(), err = r.error, n = r.lines || 0;
    frErr.hidden = !err; frErr.textContent = err || "";
    frGo.disabled = !!err || !n;
    frInfo.textContent = !fr.find ? "" : err ? "" : n ? `${plural(n, "line")} will change in ${target === "list" ? "the list" : "the Output"}. Example: ${clip(r.sample[0])}  →  ${clip(r.sample[1]) || "(empty)"}` : "No lines match.";
  }
  const clip = (t) => (t.length > 40 ? t.slice(0, 40) + "…" : t);
  const loadPresets = () => { try { chrome.storage.local.get("findPresets").then((r) => { if (r.findPresets !== undefined) { presets = cleanFindPresets(r.findPresets); drawPresets(); } }).catch(() => {}); } catch {} };
  const storePresets = async () => { try { await chrome.storage.local.set({ findPresets: presets }); } catch {} };
  try { chrome.storage.onChanged.addListener((ch, area) => { if (area === "local" && ch.findPresets) { presets = cleanFindPresets(ch.findPresets.newValue); if (!presets.some((p) => p.name === presetPick)) presetPick = ""; drawPresets(); } }); } catch {}
  const setFr = (p) => { fr = { find: p.find, repl: p.repl, regex: p.regex, ic: p.ic }; frFind.value = p.find; frRepl.value = p.repl; frRe.setOn(p.regex); frIc.setOn(p.ic); drawFrInfo(); };
  function drawPresets() {
    const cur = presets.find((p) => p.name === presetPick);
    const pickSel = h("select", { "aria-label": "Saved find and replace", onchange: (e) => { presetPick = e.target.value; frForm = null; const p = presets.find((x) => x.name === presetPick); if (p) setFr(p); drawPresets(); } },
      [h("option", { value: "" }, presets.length ? "Choose a saved one…" : "None saved yet"), ...presets.map((p) => { const o = h("option", { value: p.name }, p.name); if (p.name === presetPick) o.selected = true; return o; })]);
    const canSave = !!fr.find;
    const line = h("div", { class: "line" }, h("span", { class: "hint ctll" }, "Saved"), pickSel,
      h("button", { class: "btn", disabled: !canSave, onclick: () => { frForm = { mode: "save", replace: false }; drawPresets(); frPresetEl.querySelector("input[type=text]")?.focus(); } }, "Save as…"),
      cur ? h("button", { class: "btn", disabled: !canSave, title: "Overwrite this saved one with what is in the boxes now", onclick: async () => { presets[presets.indexOf(cur)] = { name: cur.name, find: fr.find, repl: fr.repl, regex: fr.regex, ic: fr.ic }; await storePresets(); drawPresets(); status.show(`✓ Updated "${cur.name}"`, { ttl: 3000 }); } }, "Update") : null,
      moreMenu([
        ["Rename…", !cur, () => { frForm = { mode: "rename", replace: false }; drawPresets(); frPresetEl.querySelector("input[type=text]")?.focus(); }],
        ["Delete", !cur, async () => { presets = presets.filter((p) => p !== cur); presetPick = ""; frForm = null; await storePresets(); drawPresets(); status.show(`Deleted "${cur.name}"`, { ttl: 3000 }); }]]));
    put(frPresetEl, line, frForm ? presetForm(cur) : null);
  }
  function presetForm(cur) {
    const rename = frForm.mode === "rename";
    const name = h("input", { type: "text", maxlength: 40, "aria-label": "Name", placeholder: "Name, e.g. Text inside ( )", value: rename ? cur.name : "", style: "min-width:220px" });
    const note = h("span", { class: "hint" }), go = h("button", { class: "btn pri" }, rename ? "Rename" : "Save");
    const done = async () => {
      const nm = cleanPresetName(name.value); if (!nm) { note.textContent = "Give it a name."; return; }
      const clash = presets.find((p) => p.name.toLowerCase() === nm.toLowerCase() && p !== (rename ? cur : null));
      if (clash && !frForm.replace) { frForm.replace = true; go.textContent = `Replace "${clash.name}"`; note.textContent = "That name is already used."; return; }
      if (!clash && !rename && presets.length >= MAX_FIND_PRESETS) { note.textContent = `You can keep up to ${MAX_FIND_PRESETS}. Delete one first.`; return; }
      if (rename) { presets = presets.filter((p) => p !== clash); presets[presets.indexOf(cur)] = { ...cur, name: nm }; }
      else { presets = presets.filter((p) => p !== clash); presets.push({ name: nm, find: fr.find, repl: fr.repl, regex: fr.regex, ic: fr.ic }); }
      presetPick = nm; frForm = null; await storePresets(); drawPresets(); status.show(`✓ Saved "${nm}"`, { ttl: 3000 });
    };
    go.onclick = done; name.onkeydown = (e) => { if (e.key === "Enter") done(); else if (e.key === "Escape") { frForm = null; drawPresets(); } };
    name.oninput = () => { if (frForm.replace) { frForm.replace = false; go.textContent = rename ? "Rename" : "Save"; note.textContent = ""; } };
    return h("div", { class: "line" }, name, go, h("button", { class: "btn", onclick: () => { frForm = null; drawPresets(); } }, "Cancel"), note);
  }
  put(frEl,
    h("div", { class: "head" }, h("span", { class: "label" }, "Edit"), h("span", { class: "spacer" })),
    routeRow, chainEl,
    h("div", { class: "eblk" }, h("div", { class: "esub" }, "Quick edits"), editRow),
    h("div", { class: "eblk" }, h("div", { class: "esub" }, "Find and replace"),
      h("div", { class: "line" }, frFind, h("span", { class: "hint" }, "→"), frRepl, frRe, frIc, frGo),
      frInfo, frErr, frPresetEl));
  drawPresets(); loadPresets();
  root.append(inputsEl, frEl, outEl, h("div", { class: "hint", style: "margin:4px 2px" }, "Your list stays in this browser and is never sent anywhere. It is kept only if you save a workspace. Saved find and replace entries are also kept in this browser."));
  update(); drawTools();
  // Values sent from another tool (Merge CSV) go into the list; Undo last puts the old list back.
  receive("list-editor-input", (text) => { snapshot(); a = text; original = text; taA.value = text; editText = null; steps = []; update(); drawTools(); const n = text.split("\n").filter((x) => x.trim()).length; status.show(`Received ${n.toLocaleString("en-AU")} value${n === 1 ? "" : "s"} from Merge CSV in the list`, { undo: () => undoBtn.click(), ttl: 8000 }); });
  return root;
}

// ---------------- Encode / Decode ----------------
export function createEncodeView() {
  let kind = "base64", dir = "encode", input = "", encoding = "utf8", urlSafe = false, pad = true, urlMode = "component", plusAsSpace = false;
  const root = h("div"), optsEl = h("div", { class: "panel" }), outEl = h("div", { class: "panel" });
  const ta = area("Paste or type text here", 5, (v) => { input = v; drawOut(); });
  let last = "";
  const status = createStatus();

  function compute() {
    if (input === "") return { text: "" };
    if (kind === "base64") {
      if (dir === "encode") return { text: b64Encode(input, { encoding, urlSafe, pad }) };
      const r = b64Decode(input, { encoding });
      return r.error ? { error: r.error } : r.text === null ? { text: r.hex, note: r.note } : { text: r.text };
    }
    return dir === "encode" ? urlEncode(input, urlMode) : urlDecode(input, { plusAsSpace });
  }
  const swapBtn = h("button", { class: "btn", title: "Use the result as the new input and flip direction", onclick: () => { input = last; ta.value = last; dir = dir === "encode" ? "decode" : "encode"; drawOpts(); drawOut(); } }, "⇅ Swap");
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, swapBtn, h("button", { class: "btn", onclick: () => { input = ""; ta.value = ""; drawOut(); ta.focus(); } }, "Clear"), status.el);
  function drawOut() {
    const r = compute(); last = r.text || ""; swapBtn.disabled = !last;
    put(outEl, 
      outputBar({ label: dir === "encode" ? "Encoded" : "Decoded", get: () => last, filename: dir === "encode" ? "encoded.txt" : "decoded.txt", self: "decoders-base64-url", status, what: dir === "encode" ? "the encoded text" : "the decoded text" }),
      r.error ? h("div", { class: "err" }, r.error) : h("textarea", { rows: 5, readonly: true, style: "width:100%;box-sizing:border-box", spellcheck: "false" }, last),
      r.note ? h("div", { class: "warn" }, r.note) : null);
  }
  function drawOpts() {
    put(optsEl, 
      h("div", { class: "line", style: "margin:0 0 8px" }, segmented([["base64", "Base64"], ["url", "URL"]], kind, (id) => { kind = id; drawOpts(); drawOut(); }, "Kind"),
        h("span", { class: "spacer", style: "flex:1" }), segmented([["encode", "Encode"], ["decode", "Decode"]], dir, (id) => { dir = id; drawOpts(); drawOut(); }, "Direction")),
      h("div", { class: "label" }, "Input"), ta,
      exampleChips(kind === "base64"
        ? [["Text → Base64", () => { dir = "encode"; return "IAM Toolkit: test@example.com"; }], ["Base64 → text", () => { dir = "decode"; return "SUFNIFRvb2xraXQ6IHRlc3RAZXhhbXBsZS5jb20="; }]]
        : [["Encode a filter", () => { dir = "encode"; return "department eq 'Library & Info'"; }], ["Decode %20 text", () => { dir = "decode"; return "startswith%28displayName%2C%27Dan%27%29"; }]],
        (v) => { input = v; drawOpts(); ta.value = v; drawOut(); }),
      ...(kind === "base64" ? [
        h("div", { class: "line", style: "margin-top:8px" }, h("span", { class: "hint" }, "Text encoding"), segmented([["utf8", "UTF-8", "Default"], ["utf16le", "UTF-16LE", "For PowerShell -EncodedCommand"]], encoding, (v) => { encoding = v; drawOut(); }, "Text encoding")),
        dir === "encode" ? checks(check("URL-safe", urlSafe, (v) => { urlSafe = v; drawOut(); }, "Use - and _ instead of + and /"), check("Include = padding", pad, (v) => { pad = v; drawOut(); })) : h("div", { class: "hint", style: "margin-top:6px" }, "Standard and URL-safe Base64 are both accepted, with or without padding."),
      ] : [
        dir === "encode"
          ? h("div", { class: "line", style: "margin-top:8px" }, h("span", { class: "hint" }, "Encode as"), segmented([["component", "Value", "Also encodes / ? & = :"], ["full", "Whole URL", "Keeps / ? & = : as they are"]], urlMode, (v) => { urlMode = v; drawOut(); }, "Encode as"))
          : checks(check("Treat + as a space", plusAsSpace, (v) => { plusAsSpace = v; drawOut(); }, "For form-style query strings")),
      ]));
  }
  root.append(optsEl, outEl);
  drawOpts(); drawOut();
  return root;
}

// ---------------- Compare ----------------
// Two ways to compare two inputs: Text (line by line: what changed, in order) and Lists (as sets: what is only in one, or in both, order ignored).
export function createDiffView() {
  let a = "", b = "", ignoreWs = false, ignoreCase = false, asJson = false, all = false;
  let mode = "text", la = "", lb = "", lic = true, lsplit = { comma: false, semi: false, tab: false, space: false, other: false }, lother = "", lshow = "onlyA", lfmt = "plain";
  const lsq = { quote: true, brackets: true, multiline: false, chunk: 0 };
  const root = h("div"), inEl = h("div", { class: "panel" }), outEl = h("div", { class: "panel" });
  // Each mode has its own boxes, so switching never loses what is typed. A box that gets text while hidden (Send to, or a restored workspace) brings its mode forward.
  const taA = area("Original", 6, (v) => { a = v; if (mode !== "text") setMode("text"); else drawOut(); }), taB = area("Changed", 6, (v) => { b = v; if (mode !== "text") setMode("text"); else drawOut(); });
  const taLA = area("List A: one item per line", 6, (v) => { la = v; if (mode !== "lists") setMode("lists"); else drawOut(); }), taLB = area("List B: one item per line", 6, (v) => { lb = v; if (mode !== "lists") setMode("lists"); else drawOut(); });
  const MAX_ROWS = 2000;

  function prep() {
    if (!asJson) return { a, b };
    const out = {};
    for (const [k, text, name] of [["a", a, "Original"], ["b", b, "Changed"]]) {
      if (text.trim() === "") { out[k] = ""; continue; }
      const r = formatJson(text, { indent: 2, sortKeys: true });
      if (r.error) return { error: `${name} isn't valid JSON — ${r.error}${r.line ? ` (line ${r.line}, column ${r.col})` : ""}` };
      out[k] = r.text;
    }
    return out;
  }
  const toText = (ops) => ops.map((o) => (o.type === "skip" ? `@@ ${o.count} unchanged line${o.count === 1 ? "" : "s"} @@` : `${o.type === "add" ? "+" : o.type === "del" ? "-" : " "}${o.text}`)).join("\n");

  let diffText = "";
  const status = createStatus();
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" },
    h("button", { class: "btn", onclick: () => { if (mode === "lists") { [la, lb] = [lb, la]; taLA.value = la; taLB.value = lb; } else { [a, b] = [b, a]; taA.value = a; taB.value = b; } drawOut(); } }, "⇅ Swap"),
    h("button", { class: "btn", onclick: () => { if (mode === "lists") { la = lb = ""; taLA.value = taLB.value = ""; taLA.focus(); } else { a = b = ""; taA.value = taB.value = ""; taA.focus(); } drawOut(); } }, "Clear"),
    status.el);

  // ---- lists mode ----
  const LKINDS = [["onlyA", "A only", "In A but not in B"], ["onlyB", "B only", "In B but not in A"], ["both", "Both", "In both A and B"], ["union", "All", "Everything in A or B, without duplicates"], ["either", "Not in both", "In A or B but not in both"]];
  const LSEPS = [["comma", "Comma", ","], ["semi", "Semicolon", ";"], ["tab", "Tab", "\t"], ["space", "Space", " "]];
  const splitList = () => [...LSEPS.filter(([k]) => lsplit[k]).map(([, , c]) => c), ...(lsplit.other && lother ? [lother] : [])];
  const plural = (n, w) => `${n.toLocaleString("en-AU")} ${w}${n === 1 ? "" : "s"}`;
  const lstat = (t) => { const x = listStats(t, { ignoreCase: lic, splitOn: splitList() }); return x.total ? `${x.total} item${x.total === 1 ? "" : "s"}, ${x.unique} unique${x.duplicates ? `, ${x.duplicates} duplicate${x.duplicates === 1 ? "" : "s"}` : ""}` : " "; };
  const statsLA = h("div", { class: "hint" }), statsLB = h("div", { class: "hint" }), lOptsEl = h("div", { class: "optrows" });
  function drawLOpts() {
    const pill = (label, on, cb) => h("button", { type: "button", class: "pill" + (on ? " on" : ""), "aria-pressed": String(on), onclick: cb }, label);
    const other = h("input", { type: "text", class: "othersep", value: lother, placeholder: "e.g. |", maxlength: 5, spellcheck: "false", "aria-label": "Other separator", oninput: (e) => { lother = e.target.value; drawOut(); } });
    put(lOptsEl,
      h("div", { class: "srow2" }, h("div", { class: "ost inl", title: "UPNs and emails aren't case-sensitive." }, h("b", {}, "Matching"), h("span", { class: "sub" }, "How items are matched")), h("div", { class: "chiprow" }, pill("Ignore case", lic, () => { lic = !lic; drawLOpts(); drawOut(); }))),
      h("div", { class: "srow2 splitrow" }, h("div", { class: "ost inl", title: "Lines are always split on new lines. These add other separators, for pasted text." }, h("b", {}, "Also split on")),
        h("div", { class: "chiprow" }, LSEPS.map(([k, l]) => pill(l, lsplit[k], () => { lsplit[k] = !lsplit[k]; drawLOpts(); drawOut(); })),
          pill("Other…", lsplit.other, () => { lsplit.other = !lsplit.other; drawLOpts(); drawOut(); if (lsplit.other) lOptsEl.querySelector(".othersep")?.focus(); }), lsplit.other ? other : null)));
  }
  function drawListsOut() {
    diffText = "";
    statsLA.textContent = lstat(la); statsLB.textContent = lstat(lb);
    if (!la.trim() && !lb.trim()) { put(outEl, h("div", { class: "hint" }, "Paste two lists above to see what is only in one, and what is in both.")); return; }
    const r = compareLists(la, lb, { ignoreCase: lic, splitOn: splitList() }), plain = r[lshow].join("\n");
    let text = plain, note = "";
    if (lfmt === "sql") { const q = sqlList(plain, { quote: lsq.quote, brackets: lsq.brackets, multiline: lsq.multiline, chunk: lsq.chunk, ignoreCase: lic }); text = q.text; note = q.count ? `${plural(q.count, "value")}${q.lists > 1 ? ` in ${q.lists} lists` : ""}, duplicates removed` : ""; }
    else { const n = plain.split("\n").filter((x) => x.trim()).length; note = n ? plural(n, "item") : ""; }
    const area2 = h("textarea", { rows: Math.min(10, Math.max(3, text.split("\n").length)), readonly: true, style: "width:100%;box-sizing:border-box;margin-top:5px", spellcheck: "false", placeholder: "The result appears here", "aria-label": "Result" }); area2.value = text;
    put(outEl,
      outputBar({ label: "Result", note: h("span", { class: "hint" }, note), get: () => text, filename: "compare-result.txt", self: "tools-compare", status, what: "the result", copyTitle: "Copy the result" }),
      h("div", { class: "line", style: "margin-top:6px" }, segmented(LKINDS.map(([id, label]) => [id, `${label} (${r[id].length})`]), lshow, (id) => { lshow = id; drawOut(); }, "Show the result for")),
      h("div", { class: "line", style: "margin-top:6px" }, h("span", { class: "hint" }, "Format"), segmented([["plain", "Plain list"], ["sql", "SQL list"]], lfmt, (id) => { lfmt = id; drawOut(); }, "Format")),
      ...(lfmt === "sql" ? [h("div", { class: "line", style: "margin-top:6px;flex-wrap:wrap" },
        chip("Quote values", lsq.quote, (v) => { lsq.quote = v; drawOut(); }), chip("Brackets", lsq.brackets, (v) => { lsq.brackets = v; drawOut(); }), chip("One per line", lsq.multiline, (v) => { lsq.multiline = v; drawOut(); }),
        h("span", { class: "hint" }, "Split every"), sel([[0, "no split"], [500, "500"], [1000, "1,000"]], lsq.chunk, (v) => { lsq.chunk = +v; drawOut(); }), h("span", { class: "hint" }, "values"))] : []),
      h("div", { class: "hint", style: "margin-top:6px" }, `${LKINDS.find((k) => k[0] === lshow)[2]}${r.dupesA.length || r.dupesB.length ? `. Duplicates ignored: ${r.dupesA.length} in A, ${r.dupesB.length} in B` : ""}`), area2);
  }

  // ---- text mode ----
  function drawTextOut() {
    diffText = "";
    if (a === "" && b === "") { put(outEl, h("div", { class: "hint" }, "Paste two versions above to see what changed.")); return; }
    const p = prep();
    if (p.error) { put(outEl, h("div", { class: "err" }, p.error)); return; }
    const r = diffLines(p.a, p.b, { ignoreWhitespace: ignoreWs, ignoreCase });
    if (r.error) { put(outEl, h("div", { class: "err" }, r.error)); return; }
    const rows = all ? r.ops : collapseContext(r.ops, 3);
    const shown = rows.slice(0, MAX_ROWS); diffText = toText(rows);
    put(outEl, 
      outputBar({ label: "Differences", note: r.same ? null : h("span", { class: "hint" }, `+${r.added} added, −${r.removed} removed`), get: () => diffText, filename: "diff.txt", self: "tools-compare", status, what: "the diff", copyTitle: "Copy the diff" }),
      r.same ? h("div", { class: "banner ok" }, "No differences" + (ignoreWs || ignoreCase || asJson ? " (with the options below applied)" : "")) :
        h("div", { class: "diff" }, shown.map((o) => o.type === "skip"
          ? h("div", { class: "dl skip" }, `… ${o.count} unchanged line${o.count === 1 ? "" : "s"} …`)
          : h("div", { class: "dl " + o.type }, h("span", { class: "n" }, String(o.type === "add" ? o.b : o.a ?? o.b)), h("span", { class: "s" }, o.type === "add" ? "+" : o.type === "del" ? "−" : ""), h("span", { class: "t" }, o.text || " ")))),
      rows.length > MAX_ROWS ? h("div", { class: "warn" }, `Showing the first ${MAX_ROWS} rows of ${rows.length}. Use Copy diff for everything.`) : null);
  }
  const drawOut = () => (mode === "lists" ? drawListsOut() : drawTextOut());

  const textIn = h("div", {}, h("div", { class: "label" }, "Original"), taA, h("div", { class: "label", style: "margin-top:8px" }, "Changed"), taB,
    checks(
      check("Compare as JSON", asJson, (v) => { asJson = v; drawOut(); }, "Format and sort keys first, so layout and key order don't matter"),
      check("Ignore whitespace", ignoreWs, (v) => { ignoreWs = v; drawOut(); }, "Ignore differences in spaces and tabs"),
      check("Ignore case", ignoreCase, (v) => { ignoreCase = v; drawOut(); }),
      check("Show all lines", all, (v) => { all = v; drawOut(); }, "Don't hide unchanged lines")));
  const listIn = h("div", {}, h("div", { class: "label" }, "List A"), taLA, statsLA, h("div", { class: "label", style: "margin-top:8px" }, "List B"), taLB, statsLB, lOptsEl);
  const modeSeg = segmented([["text", "Text", "Line by line: what changed, in order"], ["lists", "Lists", "As sets: what is only in one, or in both. Order ignored"]], mode, (m) => setMode(m), "Compare as");
  function setMode(m) { mode = m; modeSeg.set(m); textIn.hidden = m !== "text"; listIn.hidden = m !== "lists"; drawOut(); }
  drawLOpts();
  inEl.append(h("div", { class: "line", style: "margin-bottom:6px" }, h("span", { class: "hint" }, "Compare as"), modeSeg), textIn, listIn);
  root.append(inEl, outEl);
  setMode("text");
  return root;
}

// ---------------- JSON ----------------
export function createJsonView() {
  let input = "", mode = "format", indent = "2", sortKeys = false, last = "";
  const root = h("div"), inEl = h("div", { class: "panel" }), outEl = h("div", { class: "panel" });
  const ta = area("Paste JSON (a Graph response, a Saviynt payload, a config…)", 8, (v) => { input = v; drawOut(); });

  const status = createStatus();
  const useBtn = h("button", { class: "btn", title: "Replace the input with the result", onclick: () => { if (!last) return; input = last; ta.value = last; drawOut(); } }, "Use as input");
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, useBtn, h("button", { class: "btn", onclick: () => { input = ""; ta.value = ""; drawOut(); ta.focus(); } }, "Clear"), status.el);
  function drawOut() {
    last = ""; useBtn.disabled = true;
    if (input.trim() === "") { put(outEl, h("div", { class: "hint" }, "Paste some JSON above to format, minify or validate it.")); return; }
    const r = mode === "minify" ? minifyJson(input, { sortKeys }) : formatJson(input, { indent: indent === "tab" ? "tab" : Number(indent), sortKeys });
    if (r.error) {
      const lines = input.split("\n"), where = r.line ? `Line ${r.line}, column ${r.col}` : "";
      put(outEl, h("div", { class: "banner bad" }, h("b", {}, "Not valid JSON"), h("div", {}, r.error), where ? h("div", { class: "hint" }, where) : null),
        r.line ? h("pre", {}, `${lines[r.line - 1] ?? ""}\n${" ".repeat(Math.max(0, r.col - 1))}^`) : null);
      return;
    }
    last = r.text; useBtn.disabled = false;
    const s = jsonStats(r.value);
    const pre = h("pre", { class: "json", style: "max-height:420px;overflow:auto" });
    pre.append(...(last.length > 200000 ? [last] : highlightJson(last)));
    put(outEl, 
      h("div", { class: "banner ok" }, `✓ Valid JSON — ${s.type}${s.top ? `, ${s.top}` : ""}, ${s.keys} key${s.keys === 1 ? "" : "s"} in total, nesting depth ${s.depth}`),
      h("div", { style: "margin-top:8px" }, outputBar({ label: mode === "minify" ? "Minified" : "Formatted", note: h("span", { class: "hint" }, `${last.length.toLocaleString()} characters`), get: () => last, filename: mode === "minify" ? "minified.json" : "formatted.json", self: "tools-json", status, what: "the JSON" })),
      pre);
  }
  inEl.append(
    h("div", { class: "label" }, "Input"), ta,
    h("div", { class: "line", style: "margin-top:8px" },
      segmented([["format", "Format"], ["minify", "Minify"]], mode, (id) => { mode = id; drawOut(); }, "Mode"),
      h("span", { class: "spacer" }), h("span", { class: "hint" }, "Indent"), segmented([["2", "2 spaces"], ["4", "4 spaces"], ["tab", "Tab"]], indent, (v) => { indent = v; drawOut(); }, "Indent")),
    checks(check("Sort keys A→Z", sortKeys, (v) => { sortKeys = v; drawOut(); })));
  root.append(inEl, outEl);
  drawOut();
  return root;
}
