import { h } from "./builder.js";
import { SECTIONS, GROUPS, parseImport, normTags, normBinds } from "./lib/reference.js";
import { SAVIYNT_ATTRIBUTES } from "./lib/saviyntRule.js";
import { attachSuggest } from "./suggest.js";
import { loadRef, loadSections, countRef, addRef, updateRef, removeRef, importRef, addTable, updateTable, removeTable } from "./reference.js";

const put = (el, ...k) => el.replaceChildren(...k.flat().filter((x) => x != null && x !== false));

// The Reference page: your own lookup tables (endpoints, custom property labels), grouped by system, used by suggestion lists in the tools.
export function createReferenceView() {
  const groups = GROUPS.filter((g) => SECTIONS.some((s) => s.group === g));
  let all = [...SECTIONS], tableForm = null, filterOpen = false, tagFilter = new Set(), addOpen = null, sortBy = "name", sortDir = 1, cur = SECTIONS[0].id, query = "", editing = null, importOpen = false, note = "", noteBad = false;
  const root = h("div", { class: "refview" }), topEl = h("div", { class: "panel" }), bodyEl = h("div", { class: "panel" });
  const sec = () => all.find((s) => s.id === cur) || all[0];
  const copy = (text, el) => { try { navigator.clipboard.writeText(text); } catch {} const old = el.textContent; el.classList.add("copied"); setTimeout(() => el.classList.remove("copied"), 700); el.title = "Copied"; setTimeout(() => (el.title = "Click to copy"), 900); void old; };
  const cell = (text, mono) => { const td = h("td", { class: "cp" + (mono ? " m" : ""), title: "Click to copy" }, text); td.addEventListener("click", () => copy(text, td)); return td; };
  const remember = () => { try { chrome.storage.local.set({ refLast: { id: cur } }); } catch {} };
  const say = (t, bad) => { note = t; noteBad = !!bad; };

  const search = h("input", { class: "refsearch", placeholder: "Search all…", "aria-label": "Search all reference tables", spellcheck: "false", oninput: (e) => { query = e.target.value; drawBody(); } });
  async function drawTop() {
    const counts = await countRef(), g = sec().group;
    put(topEl, h("div", { class: "line", style: "margin:0 0 8px" }, h("span", { class: "hint", style: "margin:0" }, "Names and keys the Saviynt tools suggest as you type"), h("span", { class: "spacer" }), search),
      groups.length > 1 ? h("div", { class: "reftabs", role: "tablist" }, ...groups.map((x) => h("button", { type: "button", role: "tab", class: "reftab" + (x === g ? " on" : ""), "aria-selected": String(x === g), onclick: () => { cur = SECTIONS.find((s) => s.group === x).id; editing = null; say(""); remember(); redraw(); } }, x))) : null,
      h("div", { class: "refpills" }, ...all.filter((s) => s.group === g).map((s) => h("button", { type: "button", class: "refpill" + (s.id === cur && !tableForm ? " on" : ""), "aria-pressed": String(s.id === cur && !tableForm), onclick: () => { cur = s.id; tableForm = null; editing = null; importOpen = false; addOpen = null; tagFilter = new Set(); say(""); query = ""; search.value = ""; remember(); redraw(); } }, s.title, counts[s.id] ? h("span", {}, String(counts[s.id])) : null)),
        g === "Saviynt" ? h("button", { type: "button", class: "refpill add" + (tableForm && !tableForm.id ? " on" : ""), onclick: () => { tableForm = { title: "", binds: [] }; query = ""; search.value = ""; say(""); redraw(); } }, "+ New table") : null));
  }

  const toggleTag = (t) => { const k = t.toLowerCase(); tagFilter.has(k) ? tagFilter.delete(k) : tagFilter.add(k); drawBody(); };
  const tagPill = (t) => h("button", { type: "button", class: "tagpill" + (tagFilter.has(t.toLowerCase()) ? " on" : ""), title: "Filter by " + t, onclick: () => toggleTag(t) }, t);
  const tagList = (list) => { const all = new Map(); for (const e of list) for (const t of e.tags) all.set(t.toLowerCase(), all.get(t.toLowerCase()) || t); return [...all.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })); };
  const filterBtn = (list) => { const tags = tagList(list);
    const btn = h("button", { type: "button", class: "btn" + (tagFilter.size ? " on" : ""), "aria-haspopup": "true", "aria-expanded": String(filterOpen), onclick: (ev) => { ev.stopPropagation(); filterOpen = !filterOpen; drawBody(); } }, tagFilter.size ? `Filter · ${tagFilter.size}` : "Filter");
    const pop = filterOpen ? h("div", { class: "fpop", role: "menu", onclick: (ev) => ev.stopPropagation() }, h("div", { class: "hint", style: "margin:0 0 6px" }, "Show entries with all of these tags"),
      ...(tags.length ? tags.map((t) => h("label", { class: "fopt" }, h("input", { type: "checkbox", checked: tagFilter.has(t.toLowerCase()), onchange: () => toggleTag(t) }), t)) : [h("div", { class: "hint" }, "No tags yet. Add some when you add or edit an entry.")]),
      tagFilter.size ? h("button", { type: "button", class: "linkbtn", style: "margin-top:6px", onclick: () => { tagFilter = new Set(); drawBody(); } }, "Clear filter") : null) : null;
    return h("span", { class: "fwrap" }, btn, pop); };
  const sortTh = (k, label) => { const on = sortBy === k; return h("th", { "aria-sort": on ? (sortDir > 0 ? "ascending" : "descending") : "none" }, h("button", { type: "button", class: "sorth" + (on ? " on" : ""), title: "Sort by " + label.toLowerCase(), onclick: () => { if (sortBy === k) sortDir = -sortDir; else { sortBy = k; sortDir = 1; } drawBody(); } }, label, h("span", { "aria-hidden": "true" }, on ? (sortDir > 0 ? " ▲" : " ▼") : ""))); };
  async function drawBody() {
    if (query.trim()) return drawResults();
    if (tableForm) return drawTableForm();
    const s = sec(), allItems = await loadRef(s.id), sk = sortBy === "system" && !s.system ? "name" : sortBy, items = allItems.filter((e) => [...tagFilter].every((t) => e.tags.some((x) => x.toLowerCase() === t))).sort((a, b) => sortDir * String(a[sk] ?? "").localeCompare(String(b[sk] ?? ""), undefined, { numeric: true, sensitivity: "base" }));
    const showAdd = addOpen ?? !allItems.length;
    const nm = h("input", { placeholder: s.name, "aria-label": `New ${s.name.toLowerCase()}`, style: "width:190px", spellcheck: "false" }), ky = h("input", { class: "mono", placeholder: s.key, "aria-label": `New ${s.key.toLowerCase()}`, style: "width:120px", spellcheck: "false" }), nt = h("input", { placeholder: "Note (optional)", "aria-label": "New note", style: "flex:1;min-width:120px", spellcheck: "false" }), sy = s.system ? h("input", { placeholder: s.systemHead, "aria-label": "New system name", style: "width:170px", spellcheck: "false" }) : null;
    const tg = s.tags ? h("input", { placeholder: "Tags (comma separated)", "aria-label": "New tags", style: "width:170px", spellcheck: "false" }) : null;
    if (sy) attachSuggest(sy, () => [...new Set(allItems.map((x) => x.system).filter(Boolean))]);
    const doAdd = async () => { const r = await addRef(s.id, { name: nm.value, key: ky.value, system: sy?.value, tags: tg?.value, note: nt.value }); if (r === "ok") { say(""); addOpen = true; drawTop(); drawBody(); setTimeout(() => bodyEl.querySelector('[aria-label^="New "]')?.focus(), 0); } else { say(r, true); drawMsg(); } };
    [nm, ky, sy, tg, nt].filter(Boolean).forEach((i) => i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doAdd(); } }));
    const msgEl = h("div", { class: "hint", style: "margin:4px 0 0" }); const drawMsg = () => { msgEl.textContent = note; msgEl.style.color = noteBad ? "var(--danger-text)" : ""; };
    const importTa = h("textarea", { rows: 5, style: "width:100%;box-sizing:border-box;margin-top:6px", spellcheck: "false", "aria-label": "Paste entries", placeholder: `Paste ${s.name.toLowerCase()} and ${s.key.toLowerCase()} columns (comma or tab separated, header row optional)` });
    const doImport = async () => { const rows = parseImport(importTa.value, s); if (!rows.length) { say("Nothing to import. Paste two columns: name and key.", true); drawMsg(); return; }
      const r = await importRef(s.id, rows); say(`Imported: ${r.added} added, ${r.updated} updated${r.skipped ? `, ${r.skipped} skipped (missing or invalid)` : ""}.`, false); importOpen = false; drawTop(); drawBody(); };
    put(bodyEl, h("div", { class: "head" }, h("span", { class: "label" }, s.title), h("span", { class: "spacer" }), s.custom ? h("button", { class: "btn", onclick: () => { tableForm = { id: s.id, title: s.title, binds: [...s.binds] }; say(""); redraw(); } }, "Edit table") : null, s.tags ? filterBtn(allItems) : null, h("button", { class: "btn", onclick: () => { addOpen = !showAdd; importOpen = false; drawBody(); } }, showAdd ? "Hide add" : "Add"), h("button", { class: "btn", onclick: () => { importOpen = !importOpen; drawBody(); } }, "Import…")),
      h("div", { class: "hint", style: "margin:0 0 8px" }, s.hint),
      importOpen ? h("div", { style: "margin-bottom:8px" }, importTa, h("div", { class: "line", style: "margin-top:6px" }, h("button", { class: "btn primary", onclick: doImport }, "Add or update"), h("button", { class: "btn", onclick: () => { importOpen = false; drawBody(); } }, "Cancel"), h("span", { class: "hint" }, "Matching entries are updated, the rest added."))) : null,
      showAdd ? h("div", { class: "line refadd" }, nm, ky, sy, tg, nt, h("button", { class: "btn", onclick: doAdd }, "Add")) : null, msgEl,
      items.length ? h("table", { class: "reft" }, h("thead", {}, h("tr", {}, sortTh("name", s.name), sortTh("key", s.key), s.system ? sortTh("system", s.systemHead) : null, s.tags ? h("th", {}, "Tags") : null, sortTh("note", "Note"), h("th", {}, ""))),
        h("tbody", {}, ...items.map((e) => editing && editing.name === e.name && editing.key === e.key ? editRow(s, e) : h("tr", {}, cell(e.name), cell(e.key, true), s.system ? h("td", {}, e.system) : null, s.tags ? h("td", {}, ...e.tags.map(tagPill)) : null, h("td", { class: "note" }, e.note),
          h("td", { class: "ra" }, h("button", { class: "btn", onclick: () => { editing = e; say(""); drawBody(); } }, "Edit"),
            h("button", { class: "btn ic", title: "Delete", "aria-label": `Delete ${e.name}`, onclick: async () => { await removeRef(s.id, e); drawTop(); drawBody(); } }, "✕")))))) : h("div", { class: "hint", style: "margin-top:10px" }, allItems.length ? "No entries have all of those tags." : "Nothing here yet. Add one, or use Import."));
    drawMsg();
  }
  function editRow(s, e) {
    const nm = h("input", { value: e.name, "aria-label": `Edit ${s.name.toLowerCase()}`, spellcheck: "false" }), ky = h("input", { class: "mono", value: e.key, "aria-label": `Edit ${s.key.toLowerCase()}`, spellcheck: "false" }), nt = h("input", { value: e.note, "aria-label": "Edit note", spellcheck: "false" }), sy = s.system ? h("input", { value: e.system, "aria-label": "Edit system name", spellcheck: "false" }) : null, tg = s.tags ? h("input", { value: e.tags.join(", "), "aria-label": "Edit tags", spellcheck: "false" }) : null;
    const msg = h("div", { class: "hint", style: "color:var(--danger-text);margin:2px 0 0" });
    const save = async () => { const r = await updateRef(s.id, e, { name: nm.value, key: ky.value, system: sy?.value, tags: tg?.value, note: nt.value }); if (r === "ok") { editing = null; drawTop(); drawBody(); } else msg.textContent = r; };
    [nm, ky, sy, tg, nt].filter(Boolean).forEach((i) => i.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); save(); } else if (ev.key === "Escape") { editing = null; drawBody(); } }));
    setTimeout(() => nm.focus(), 0);
    return h("tr", { class: "editing" }, h("td", {}, nm), h("td", {}, ky), sy ? h("td", {}, sy) : null, tg ? h("td", {}, tg) : null, h("td", {}, nt, msg), h("td", { class: "ra" }, h("button", { class: "btn primary", onclick: save }, "Save"), h("button", { class: "btn", onclick: () => { editing = null; drawBody(); } }, "Cancel")));
  }
  async function drawResults() {
    const q = query.trim().toLowerCase(), rows = [];
    for (const s of all) for (const e of await loadRef(s.id)) if ([e.name, e.key, e.system, e.tags.join(" "), e.note].some((x) => x.toLowerCase().includes(q))) rows.push({ s, e });
    put(bodyEl, h("div", { class: "head" }, h("span", { class: "label" }, `Search results (${rows.length})`)),
      rows.length ? h("table", { class: "reft" }, h("thead", {}, h("tr", {}, h("th", {}, "Table"), h("th", {}, "Name"), h("th", {}, "Key"), h("th", {}, "System name"), h("th", {}, "Tags"), h("th", {}, "Note"))),
        h("tbody", {}, ...rows.map(({ s, e }) => h("tr", {}, h("td", {}, h("button", { class: "linkbtn", onclick: () => { cur = s.id; query = ""; search.value = ""; remember(); redraw(); } }, s.title)), cell(e.name), cell(e.key, true), h("td", {}, e.system), h("td", {}, e.tags.join(", ")), h("td", { class: "note" }, e.note))))) : h("div", { class: "hint" }, "No matches."));
  }
  const redraw = async () => { all = await loadSections(); if (!all.some((x) => x.id === cur)) cur = SECTIONS[0].id; drawTop(); drawBody(); };
  // Create or edit one of your own tables: its name and the attributes whose values it suggests.
  function drawTableForm() {
    const f = tableForm, isNew = !f.id, nm = h("input", { value: f.title, placeholder: "Table name, e.g. Departments", "aria-label": "Table name", maxlength: "40", spellcheck: "false", style: "width:260px", oninput: (e) => { f.title = e.target.value; } });
    const chips = h("div", { class: "line", style: "flex-wrap:wrap;gap:6px;margin:6px 0" }), msg = h("div", { class: "hint", style: "color:var(--danger-text);margin:6px 0 0" });
    const drawChips = () => put(chips, ...f.binds.map((b) => h("span", { class: "bchip" }, b, h("button", { type: "button", "aria-label": `Remove ${b}`, onclick: () => { f.binds = f.binds.filter((x) => x !== b); drawChips(); } }, "×"))), f.binds.length ? null : h("span", { class: "hint", style: "margin:0" }, "None yet"));
    const addBind = (v) => { f.binds = normBinds([...f.binds, ...normBinds(v)]); drawChips(); };
    const bi = h("input", { class: "mono", placeholder: "Add an attribute, e.g. departmentname", "aria-label": "Add an attribute", spellcheck: "false", style: "width:260px" });
    attachSuggest(bi, () => SAVIYNT_ATTRIBUTES, { clearOnEsc: true, onPick: (v) => { bi.value = ""; addBind(v); } });
    bi.addEventListener("keydown", (e) => { if (e.key === "Enter" && bi.value.trim()) { e.preventDefault(); addBind(bi.value); bi.value = ""; } });
    const save = async () => { if (bi.value.trim()) { addBind(bi.value); bi.value = ""; }
      if (isNew) { const r = await addTable(f.title, f.binds); if (r.msg !== "ok") { msg.textContent = r.msg; return; } cur = r.id; tableForm = null; addOpen = null; }
      else { const r = await updateTable(f.id, f.title, f.binds); if (r !== "ok") { msg.textContent = r; return; } tableForm = null; }
      redraw(); };
    const del = async () => { const n = (await loadRef(f.id)).length; if (!confirm(`Delete the table ${f.title} and its ${n} value${n === 1 ? "" : "s"}? This can't be undone.`)) return; await removeTable(f.id); tableForm = null; cur = SECTIONS[0].id; redraw(); };
    put(bodyEl, h("div", { class: "head" }, h("span", { class: "label" }, isNew ? "New table" : "Edit table")),
      h("div", { class: "hint", style: "margin:0 0 10px" }, "Your own list of values. Name it, then choose the Saviynt attributes it belongs to: its values are suggested wherever one of those is a column or condition (User import CSV, Account import CSV, the Saviynt rule builder)."),
      h("label", { class: "fld" }, "Table name", h("div", {}, nm)),
      h("div", { class: "fld", style: "margin-top:10px" }, "Suggest for these attributes", chips, bi),
      msg, h("div", { class: "line", style: "margin-top:12px" }, h("button", { class: "btn primary", onclick: save }, isNew ? "Create table" : "Save"), h("button", { class: "btn", onclick: () => { tableForm = null; redraw(); } }, "Cancel"), h("span", { class: "spacer" }), isNew ? null : h("button", { class: "btn danger", onclick: del }, "Delete table")));
    drawChips(); setTimeout(() => nm.focus(), 0);
  }
  document.addEventListener("click", () => { if (filterOpen && root.isConnected) { filterOpen = false; drawBody(); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && filterOpen && root.isConnected) { filterOpen = false; drawBody(); } });
  root.append(topEl, bodyEl);
  loadSections().then(async (l) => { all = l; const r = await chrome.storage.local.get("refLast"); if (r.refLast && all.some((s) => s.id === r.refLast.id)) cur = r.refLast.id; redraw(); }).catch(redraw);
  try { chrome.storage.onChanged.addListener((c) => { if (c.savedRules && root.isConnected && !editing && !importOpen && !tableForm) redraw(); if (c.refLast && root.isConnected && c.refLast.newValue) { cur = c.refLast.newValue.id; tableForm = null; redraw(); } }); } catch {}
  return root;
}
