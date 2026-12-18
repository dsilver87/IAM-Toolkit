import { h } from "./builder.js";
import { SECTIONS, GROUPS, parseImport, parseImportCols, normTags, normBinds, newColId, exportTableCsv, duplicateKeys, sharesKey, missingFrom } from "./lib/reference.js";
import { SAVIYNT_ATTRIBUTES } from "./lib/saviyntRule.js";
import { attachSuggest } from "./suggest.js";
import { loadRef, loadSections, countRef, addRef, updateRef, removeRef, importRef, addTable, updateTable, removeTable, loadOrder, setOrder, moveRef, moveRefTo } from "./reference.js";

const put = (el, ...k) => el.replaceChildren(...k.flat().filter((x) => x != null && x !== false));

// The Reference tables page: your own lookup tables (endpoints, custom property labels), grouped by system, used by suggestion lists in the tools.
export function createReferenceView() {
  const groups = GROUPS.filter((g) => SECTIONS.some((s) => s.group === g));
  let all = [...SECTIONS], tableForm = null, filterOpen = false, orderOpen = false, dragE = null, tagFilter = new Set(), addOpen = null, sortBy = "", sortTable = "", sortDir = 1, cur = SECTIONS[0].id, lastIn = {}, query = "", editing = null, importOpen = false, note = "", noteBad = false;
  const root = h("div", { class: "refview" }), topEl = h("div", { class: "panel" }), bodyEl = h("div", { class: "panel" });
  const sec = () => all.find((s) => s.id === cur) || all[0];
  const copy = (text, el) => { try { navigator.clipboard.writeText(text); } catch {} const old = el.textContent; el.classList.add("copied"); setTimeout(() => el.classList.remove("copied"), 700); el.title = "Copied"; setTimeout(() => (el.title = "Click to copy"), 900); void old; };
  const cell = (text, mono) => { const td = h("td", { class: "cp" + (mono ? " m" : ""), title: "Click to copy" }, text); td.addEventListener("click", () => copy(text, td)); return td; };
  const remember = () => { try { chrome.storage.local.set({ refLast: { id: cur } }); } catch {} };
  const say = (t, bad) => { note = t; noteBad = !!bad; };

  const search = h("input", { class: "refsearch", placeholder: "Search all…", "aria-label": "Search all reference tables", spellcheck: "false", oninput: (e) => { query = e.target.value; drawBody(); } });
  const bar = h("div", { class: "line", style: "margin:0;width:100%" }), segEl = h("div", { class: "segmented", role: "tablist", "aria-label": "Reference table group" });
  async function drawTop() {
    const counts = await countRef(), g = sec().group;
    put(segEl, ...groups.map((x) => h("button", { type: "button", role: "tab", class: x === g ? "on" : "", "aria-selected": String(x === g), onclick: () => { lastIn[g] = cur; const back = all.find((s) => s.id === lastIn[x] && s.group === x); cur = (back || SECTIONS.find((s) => s.group === x)).id; editing = null; tableForm = null; say(""); remember(); redraw(); } }, x)));
    put(bar, groups.length > 1 ? segEl : null, h("span", { class: "spacer" }), search);
    put(topEl, h("div", { class: "refpills" }, ...all.filter((s) => s.group === g).map((s) => h("button", { type: "button", class: "refpill" + (s.id === cur && !tableForm ? " on" : ""), "aria-pressed": String(s.id === cur && !tableForm), onclick: () => { cur = s.id; tableForm = null; editing = null; importOpen = false; addOpen = null; tagFilter = new Set(); say(""); query = ""; search.value = ""; remember(); redraw(); } }, s.title, counts[s.id] ? h("span", {}, String(counts[s.id])) : null)),
        g === "Saviynt" ? h("button", { type: "button", class: "refpill add" + (tableForm && !tableForm.id ? " on" : ""), onclick: () => { tableForm = newForm(); query = ""; search.value = ""; say(""); redraw(); } }, "+ New table") : null));
  }

  const newForm = () => { const a = newColId(), b = newColId(); return { title: "", binds: [], heads: {}, cols: [{ id: a, name: "Value" }, { id: b, name: "Key" }], valueCol: a, hintCol: b, cprops: false }; };
  // The columns a table shows: its own, or the fixed ones of a built-in table.
  const fieldsOf = (s) => (s.cols ? s.cols.map((c) => ({ id: c.id, label: c.name, mono: c.id === s.hintCol, required: c.id === s.valueCol, get: (e) => (e.cells || {})[c.id] ?? "" }))
    : [{ id: "name", label: s.name, required: true, get: (e) => e.name }, ...(s.noKey ? [] : [{ id: "key", label: s.key, mono: true, required: !s.keyOptional, get: (e) => e.key }]), ...(s.system ? [{ id: "system", label: s.systemHead, get: (e) => e.system }] : []), { id: "note", label: s.noteHead || "Note", get: (e) => e.note }]);
  const assemble = (s, vals, tags) => (s.cols ? { cells: vals, name: vals[s.valueCol] ?? "", key: s.hintCol ? vals[s.hintCol] ?? "" : "", tags } : { name: vals.name, key: vals.key, system: vals.system, note: vals.note, tags });
  let curSort = "name";
  const toggleTag = (t) => { const k = t.toLowerCase(); tagFilter.has(k) ? tagFilter.delete(k) : tagFilter.add(k); drawBody(); };
  const tagPill = (t) => h("button", { type: "button", class: "tagpill" + (tagFilter.has(t.toLowerCase()) ? " on" : ""), title: "Filter by " + t, onclick: () => toggleTag(t) }, t);
  const tagList = (list) => { const all = new Map(); for (const e of list) for (const t of e.tags) all.set(t.toLowerCase(), all.get(t.toLowerCase()) || t); return [...all.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })); };
  const filterBtn = (list) => { const tags = tagList(list);
    const btn = h("button", { type: "button", class: "btn" + (tagFilter.size ? " on" : ""), "aria-haspopup": "true", "aria-expanded": String(filterOpen), onclick: (ev) => { ev.stopPropagation(); filterOpen = !filterOpen; orderOpen = false; drawBody(); } }, tagFilter.size ? `Filter · ${tagFilter.size}` : "Filter");
    const pop = filterOpen ? h("div", { class: "fpop", role: "menu", onclick: (ev) => ev.stopPropagation() }, h("div", { class: "hint", style: "margin:0 0 6px" }, "Show entries with all of these tags"),
      ...(tags.length ? tags.map((t) => h("label", { class: "fopt" }, h("input", { type: "checkbox", checked: tagFilter.has(t.toLowerCase()), onchange: () => toggleTag(t) }), t)) : [h("div", { class: "hint" }, "No tags yet. Add some when you add or edit an entry.")]),
      tagFilter.size ? h("button", { type: "button", class: "linkbtn", style: "margin-top:6px", onclick: () => { tagFilter = new Set(); drawBody(); } }, "Clear filter") : null) : null;
    return h("span", { class: "fwrap" }, btn, pop); };
  const sortTh = (k, label) => { const on = curSort === k; return h("th", { "aria-sort": on ? (sortDir > 0 ? "ascending" : "descending") : "none" }, h("button", { type: "button", class: "sorth" + (on ? " on" : ""), title: "Sort by " + label.toLowerCase(), onclick: () => { if (sortBy === k) sortDir = -sortDir; else { sortBy = k; sortDir = 1; } drawBody(); } }, label, h("span", { "aria-hidden": "true" }, on ? (sortDir > 0 ? " ▲" : " ▼") : ""))); };
  const clearDrop = () => bodyEl.querySelectorAll(".dropbefore,.dropafter").forEach((n) => n.classList.remove("dropbefore", "dropafter"));
  const grip = (e, canMove, order) => {
    const sid = sec().id, td = h("td", { class: "gcol" });
    if (order !== "listed") return td;
    const g = h("span", { class: "rgrip" + (canMove ? "" : " off"), title: canMove ? "Drag to reorder (Alt+↑/↓ with the keyboard)" : "Clear the sort or filter to reorder", draggable: canMove ? "true" : null, tabindex: canMove ? "0" : null, role: "button", "aria-label": `Reorder ${e.name}`,
      ondragstart: (ev) => { dragE = e; ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", e.name); g.closest("tr").classList.add("dragging"); },
      ondragend: () => { dragE = null; g.closest("tr")?.classList.remove("dragging"); clearDrop(); },
      onkeydown: async (ev) => { if (ev.altKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) { ev.preventDefault(); await moveRef(sid, e, ev.key === "ArrowUp" ? -1 : 1); await drawBody(); [...bodyEl.querySelectorAll(".rgrip")].find((x) => x.getAttribute("aria-label") === `Reorder ${e.name}`)?.focus(); } } }, "⠿");
    td.append(g); return td;
  };
  // Flag a cell whose value is not in the table its column takes values from, or a key that another entry shares.
  const mark = (td, f, e, lk, dupKeys) => { const v = f.get(e), L = lk[f.id];
    if (L && String(v).trim() && missingFrom([v], L.names).length) { td.classList.add("bad"); td.title = `Not in ${L.title}`; }
    if (f.mono && String(v).trim() && (dupKeys.get(String(v).trim().toLowerCase()) || []).length > 1) { td.classList.add("dup"); td.title = `Shared with ${dupKeys.get(String(v).trim().toLowerCase()).filter((n) => n !== e.name).join(", ")}`; }
    return td; };
  const exportCsv = (s, rows) => { const a = h("a", { href: URL.createObjectURL(new Blob(["\ufeff" + exportTableCsv(s, rows)], { type: "text/csv;charset=utf-8" })), download: `${s.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "table"}.csv` }); document.body.append(a); a.click(); a.remove(); say(`Exported ${rows.length} ${rows.length === 1 ? "entry" : "entries"}.`); };
  async function drawBody() {
    if (query.trim()) return drawResults();
    if (tableForm) return drawTableForm();
    const s = sec(), fl = fieldsOf(s), allItems = await loadRef(s.id), order = await loadOrder(s.id);
    if (sortTable !== s.id) { sortTable = s.id; sortBy = ""; sortDir = 1; }
    const lk = {}; for (const c of s.cols || []) { const src = c.from && all.find((x) => x.id === c.from); if (src) lk[c.id] = { title: src.title, names: (await loadRef(src.id)).map((r) => r.name) }; }
    const dups = duplicateKeys(s, allItems), dupKeys = new Map(dups.map((g) => [g.key.toLowerCase(), g.names]));
    const valF = fl.find((f) => f.id === (s.valueCol || "name")) || fl[0], sf = [...fl, { id: "tags", get: (e) => e.tags.join(", ") }].find((f) => f.id === sortBy) || (order === "az" ? valF : null); curSort = sf ? sf.id : "";
    const filtered = allItems.filter((e) => [...tagFilter].every((t) => e.tags.some((x) => x.toLowerCase() === t)));
    const items = sf ? [...filtered].sort((a, b) => sortDir * String(sf.get(a)).localeCompare(String(sf.get(b)), undefined, { numeric: true, sensitivity: "base" })) : filtered;
    const canMove = order === "listed" && !sf && !tagFilter.size;
    const showAdd = addOpen ?? !allItems.length;
    const inputs = fl.map((f, i) => { const el = h("input", { class: f.mono ? "mono" : "", placeholder: f.required ? f.label : `${f.label} (optional)`, "aria-label": `New ${f.label.toLowerCase()}`, style: i === 0 ? "width:190px" : "flex:1;min-width:110px;max-width:240px", spellcheck: "false" }); if (f.id === "system") attachSuggest(el, () => [...new Set(allItems.map((x) => x.system).filter(Boolean))]); if (lk[f.id]) attachSuggest(el, () => lk[f.id].names); return [f.id, el]; });
    const tg = s.tags ? h("input", { placeholder: "Tags (comma separated)", "aria-label": "New tags", style: "width:170px", spellcheck: "false" }) : null;
    const doAdd = async () => { const entry = assemble(s, Object.fromEntries(inputs.map(([id, el]) => [id, el.value])), tg?.value), share = sharesKey(s, entry, allItems), r = await addRef(s.id, entry); if (r === "ok") { say(share.length ? `Added. The key ${entry.key} is also used by ${share.join(", ")}.` : ""); addOpen = true; drawTop(); drawBody(); setTimeout(() => bodyEl.querySelector('[aria-label^="New "]')?.focus(), 0); } else { say(r, true); drawMsg(); } };
    [...inputs.map((x) => x[1]), tg].filter(Boolean).forEach((i) => i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doAdd(); } }));
    const msgEl = h("div", { class: "hint", style: "margin:4px 0 0" }); const drawMsg = () => { msgEl.textContent = note; msgEl.style.color = noteBad ? "var(--danger-text)" : ""; };
    const importTa = h("textarea", { rows: 5, style: "width:100%;box-sizing:border-box;margin-top:6px", spellcheck: "false", "aria-label": "Paste entries", placeholder: s.cols ? `Paste rows with these columns: ${s.cols.map((c) => c.name).join(", ")} (comma or tab separated, header row optional, tags last)` : `Paste ${s.name.toLowerCase()} and ${s.key.toLowerCase()} columns (comma or tab separated, header row optional)` });
    const doImport = async () => { const rows = (s.cols ? parseImportCols : parseImport)(importTa.value, s); if (!rows.length) { say("Nothing to import. Paste the columns, one entry per line.", true); drawMsg(); return; }
      const r = await importRef(s.id, rows); const why = r.problems.slice(0, 5).map((x) => `${x.row}: ${x.why}`).join(" • ") + (r.problems.length > 5 ? ` • and ${r.problems.length - 5} more` : ""); say(`Imported: ${r.added} added, ${r.updated} updated${r.skipped ? `, ${r.skipped} skipped. ${why}` : ""}.`, false); importOpen = false; drawTop(); drawBody(); };
    put(bodyEl, h("div", { class: "head" }, h("span", { class: "label" }, s.title), h("span", { class: "spacer" }),
      s.custom ? h("button", { class: "btn", onclick: () => { tableForm = { id: s.id, title: s.title, binds: [...s.binds], heads: { ...s.heads }, cols: (s.cols || []).map((c) => ({ ...c })), valueCol: s.valueCol || "", hintCol: s.hintCol || "", cprops: s.cprops }; say(""); redraw(); } }, "Edit table") : null,
      h("span", { class: "fwrap" }, h("button", { type: "button", class: "btn", "aria-haspopup": "true", "aria-expanded": String(orderOpen), title: "The order the dropdowns list these in", onclick: (ev) => { ev.stopPropagation(); orderOpen = !orderOpen; filterOpen = false; drawBody(); } }, `Dropdown order: ${order === "az" ? "A–Z" : "as listed"} ▾`),
        orderOpen ? h("div", { class: "fpop omenu", role: "menu", onclick: (ev) => ev.stopPropagation() }, h("div", { class: "hint", style: "margin:0 0 6px" }, "Order of the suggestions in the dropdowns"),
          ...[["listed", "As listed", "Same order as this table. Drag the rows to change it."], ["az", "A–Z", "Alphabetical. The table order is ignored."]].map(([m, t, d]) => h("button", { type: "button", role: "menuitemradio", "aria-checked": String(order === m), class: "oopt" + (order === m ? " on" : ""), onclick: async () => { await setOrder(s.id, m); sortBy = ""; orderOpen = false; drawBody(); } },
            h("span", { class: "otxt" }, h("b", {}, t), h("span", {}, d))))) : null),
      s.tags ? filterBtn(allItems) : null, h("button", { class: "btn", onclick: () => { addOpen = !showAdd; importOpen = false; drawBody(); } }, showAdd ? "Hide add" : "Add"), h("button", { class: "btn", onclick: () => { importOpen = !importOpen; drawBody(); } }, "Import…"), h("button", { class: "btn", title: "Download this table as a CSV file", disabled: allItems.length ? null : "true", onclick: () => exportCsv(s, allItems) }, "Export")),
      h("div", { class: "hint", style: "margin:0 0 8px" }, s.hint),
      sortBy && sf ? h("div", { class: "vnote" }, h("span", {}, `Sorted view only. The dropdowns still use the ${order === "az" ? "A–Z" : "listed"} order.`), h("button", { type: "button", class: "linkbtn", onclick: () => { sortBy = ""; sortDir = 1; drawBody(); } }, order === "az" ? "Reset view" : "Show listed order")) : null,
      dups.length ? h("div", { class: "vnote warn" }, h("span", {}, `Shared keys: ${dups.map((g) => `${g.key} (${g.names.join(", ")})`).join(" · ")}. Typing a shared key in a suggestion box finds only the first.`)) : null,
      ...Object.entries(lk).map(([id, v]) => { const miss = [...new Set(missingFrom(allItems.map((e) => (e.cells || {})[id]), v.names))]; return miss.length ? h("div", { class: "vnote warn" }, h("span", {}, `${s.cols.find((c) => c.id === id).name}: ${miss.slice(0, 5).join(", ")}${miss.length > 5 ? ` and ${miss.length - 5} more` : ""} not in ${v.title}.`)) : null; }),
      importOpen ? h("div", { style: "margin-bottom:8px" }, importTa, h("div", { class: "line", style: "margin-top:6px" }, h("button", { class: "btn primary", onclick: doImport }, "Add or update"), h("button", { class: "btn", onclick: () => { importOpen = false; drawBody(); } }, "Cancel"), h("span", { class: "hint" }, "Matching entries are updated, the rest added."))) : null,
      showAdd ? h("div", { class: "line refadd" }, ...inputs.map((x) => x[1]), tg, h("button", { class: "btn", onclick: doAdd }, "Add")) : null, msgEl,
      items.length ? h("table", { class: "reft" }, h("thead", {}, h("tr", {}, h("th", { class: "gcol" }), ...fl.map((f) => sortTh(f.id, f.label)), s.tags ? sortTh("tags", "Tags") : null, h("th", {}, ""))),
        h("tbody", { ondragover: (ev) => { const tr = dragE && ev.target.closest("tr[data-i]"); if (!tr) return; ev.preventDefault(); const r = tr.getBoundingClientRect(); clearDrop(); tr.classList.add(ev.clientY < r.top + r.height / 2 ? "dropbefore" : "dropafter"); },
            ondrop: async (ev) => { const tr = dragE && ev.target.closest("tr[data-i]"); if (!tr) return; ev.preventDefault(); const r = tr.getBoundingClientRect(), before = ev.clientY < r.top + r.height / 2, from = dragE; dragE = null; clearDrop(); await moveRefTo(s.id, from, items[Number(tr.dataset.i)], before); drawBody(); } }, ...items.map((e) => editing && editing.name === e.name && editing.key === e.key ? editRow(s, e, fl, lk, allItems) : h("tr", { "data-i": String(items.indexOf(e)) }, grip(e, canMove, order), ...fl.map((f, i) => mark(i === 0 ? cell(f.get(e)) : f.mono ? cell(f.get(e), true) : h("td", { class: f.id === "note" ? "note" : "" }, f.get(e)), f, e, lk, dupKeys)), s.tags ? h("td", {}, ...e.tags.map(tagPill)) : null,
          h("td", { class: "ra" }, h("button", { class: "btn", onclick: () => { editing = e; say(""); drawBody(); } }, "Edit"),
            h("button", { class: "btn ic", title: "Delete", "aria-label": `Delete ${e.name}`, onclick: async () => { await removeRef(s.id, e); drawTop(); drawBody(); } }, "✕")))))) : h("div", { class: "hint", style: "margin-top:10px" }, allItems.length ? "No entries have all of those tags." : `Nothing here yet. Add one, or paste rows with Import. Columns, in order: ${[...fl.map((f) => f.label), ...(s.tags ? ["Tags"] : [])].join(", ")}.`));
    drawMsg();
  }
  function editRow(s, e, fl, lk, rows) {
    const inputs = fl.map((f) => { const el = h("input", { class: f.mono ? "mono" : "", value: f.get(e), "aria-label": `Edit ${f.label.toLowerCase()}`, spellcheck: "false" }); if (lk[f.id]) attachSuggest(el, () => lk[f.id].names); return [f.id, el]; });
    const tg = s.tags ? h("input", { value: e.tags.join(", "), "aria-label": "Edit tags", spellcheck: "false" }) : null;
    const msg = h("div", { class: "hint", style: "color:var(--danger-text);margin:2px 0 0" });
    const save = async () => { const next = assemble(s, Object.fromEntries(inputs.map(([id, el]) => [id, el.value])), tg?.value), share = sharesKey(s, next, rows, rows.find((x) => x.name === e.name && x.key === e.key)), r = await updateRef(s.id, e, next); if (r === "ok") { editing = null; say(share.length ? `Saved. The key ${next.key} is also used by ${share.join(", ")}.` : ""); drawTop(); drawBody(); } else msg.textContent = r; };
    [...inputs.map((x) => x[1]), tg].filter(Boolean).forEach((i) => i.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); save(); } else if (ev.key === "Escape") { editing = null; drawBody(); } }));
    setTimeout(() => inputs[0][1].focus(), 0);
    return h("tr", { class: "editing" }, h("td", { class: "gcol" }), ...inputs.map(([, el], i) => h("td", {}, el, i === inputs.length - 1 && !tg ? msg : null)), tg ? h("td", {}, tg, msg) : null, h("td", { class: "ra" }, h("button", { class: "btn primary", onclick: save }, "Save"), h("button", { class: "btn", onclick: () => { editing = null; drawBody(); } }, "Cancel")));
  }
  async function drawResults() {
    const q = query.trim().toLowerCase(), rows = [], more = (s, e) => [e.system, ...(s.cols ? s.cols.filter((c) => c.id !== s.valueCol && c.id !== s.hintCol).map((c) => (e.cells || {})[c.id]) : []), e.note].filter(Boolean).join(" · ");
    for (const s of all) for (const e of await loadRef(s.id)) if ([e.name, e.key, e.system, e.tags.join(" "), e.note, ...Object.values(e.cells || {})].some((x) => String(x ?? "").toLowerCase().includes(q))) rows.push({ s, e });
    put(bodyEl, h("div", { class: "head" }, h("span", { class: "label" }, `Search results (${rows.length})`)),
      rows.length ? h("table", { class: "reft" }, h("thead", {}, h("tr", {}, h("th", {}, "Table"), h("th", {}, "Value"), h("th", {}, "Key"), h("th", {}, "More"), h("th", {}, "Tags"))),
        h("tbody", {}, ...rows.map(({ s, e }) => h("tr", {}, h("td", {}, h("button", { class: "linkbtn", onclick: () => { cur = s.id; query = ""; search.value = ""; remember(); redraw(); } }, s.title)), cell(e.name), cell(e.key, true), h("td", { class: "note" }, more(s, e)), h("td", {}, e.tags.join(", ")))))) : h("div", { class: "hint" }, "No matches."));
  }
  const redraw = async () => { all = await loadSections(); if (!all.some((x) => x.id === cur)) cur = SECTIONS[0].id; drawTop(); drawBody(); };
  // Create or edit one of your own tables: its name and the attributes whose values it suggests.
  function drawTableForm() {
    const f = tableForm, isNew = !f.id, nm = h("input", { value: f.title, placeholder: "Table name, e.g. Departments", "aria-label": "Table name", maxlength: "40", spellcheck: "false", style: "width:260px", oninput: (e) => { f.title = e.target.value; } });
    const chips = h("div", { class: "line", style: "flex-wrap:wrap;gap:6px;margin:6px 0" }), msg = h("div", { class: "hint", style: "color:var(--danger-text);margin:6px 0 0" });
    if (!f.cols.length) { const x = newForm(); f.cols = x.cols; f.valueCol = x.valueCol; f.hintCol = x.hintCol; }
    const colBox = h("div", { style: "margin-top:6px" });
    const fixCols = () => { if (!f.cols.some((c) => c.id === f.valueCol)) f.valueCol = f.cols[0]?.id || ""; if (!f.cols.some((c) => c.id === f.hintCol) || f.hintCol === f.valueCol) f.hintCol = ""; };
    const move = (i, d) => { const j = i + d; if (j < 0 || j >= f.cols.length) return; [f.cols[i], f.cols[j]] = [f.cols[j], f.cols[i]]; drawCols(); };
    let dragC = null;
    const dropCol = (to, before) => { const from = f.cols.findIndex((x) => x.id === dragC); dragC = null; if (from < 0) return; const [it] = f.cols.splice(from, 1); let at = f.cols.findIndex((x) => x.id === to); if (at < 0) at = f.cols.length; f.cols.splice(before ? at : at + 1, 0, it); drawCols(); };
    const drawCols = () => put(colBox, ...f.cols.map((c, i) => h("div", { class: "line colrow", style: "gap:8px;margin:0 0 6px", "data-c": c.id,
      ondragover: (ev) => { if (!dragC) return; ev.preventDefault(); const r = ev.currentTarget.getBoundingClientRect(); colBox.querySelectorAll(".dropbefore,.dropafter").forEach((n) => n.classList.remove("dropbefore", "dropafter")); ev.currentTarget.classList.add(ev.clientY < r.top + r.height / 2 ? "dropbefore" : "dropafter"); },
      ondrop: (ev) => { if (!dragC) return; ev.preventDefault(); const r = ev.currentTarget.getBoundingClientRect(); dropCol(c.id, ev.clientY < r.top + r.height / 2); } },
      h("span", { class: "rgrip", role: "button", tabindex: "0", draggable: "true", title: "Drag to reorder (Alt+↑/↓ with the keyboard)", "aria-label": `Reorder column ${i + 1}`,
        ondragstart: (ev) => { dragC = c.id; ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", c.name); ev.target.closest(".colrow").classList.add("dragging"); },
        ondragend: (ev) => { dragC = null; ev.target.closest(".colrow")?.classList.remove("dragging"); colBox.querySelectorAll(".dropbefore,.dropafter").forEach((n) => n.classList.remove("dropbefore", "dropafter")); },
        onkeydown: (ev) => { if (ev.altKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) { ev.preventDefault(); move(i, ev.key === "ArrowUp" ? -1 : 1); colBox.querySelectorAll(".rgrip")[Math.max(0, Math.min(f.cols.length - 1, i + (ev.key === "ArrowUp" ? -1 : 1)))]?.focus(); } } }, "⠿"),
      h("input", { value: c.name, placeholder: "Column name", maxlength: "30", "aria-label": `Column ${i + 1} name`, spellcheck: "false", style: "width:170px", oninput: (e) => { c.name = e.target.value; } }),
      h("label", { class: "line", style: "gap:4px;font-size:12px" }, h("input", { type: "radio", name: "valcol", checked: f.valueCol === c.id, "aria-label": `Column ${i + 1} is the suggested value`, onchange: () => { f.valueCol = c.id; fixCols(); drawCols(); } }), "Suggested value"),
      h("button", { type: "button", class: "btn" + (f.hintCol === c.id ? " on" : ""), "aria-pressed": String(f.hintCol === c.id), disabled: f.valueCol === c.id, title: "Show this column beside the suggestion", onclick: () => { f.hintCol = f.hintCol === c.id ? "" : c.id; drawCols(); } }, "Hint"),
      h("select", { "aria-label": `Column ${i + 1} takes its values from`, title: "Take this column's values from another table", onchange: (e) => { if (e.target.value) c.from = e.target.value; else delete c.from; } },
        h("option", { value: "" }, "Type freely"), ...all.filter((x) => x.id !== f.id).map((x) => h("option", { value: x.id, selected: c.from === x.id }, `From ${x.title}`))),
      h("button", { type: "button", class: "btn ic", title: "Remove column", "aria-label": `Remove column ${i + 1}`, disabled: f.cols.length < 2, onclick: () => { f.cols.splice(i, 1); fixCols(); drawCols(); } }, "✕"))),
      f.cols.length < 8 ? h("button", { type: "button", class: "btn", onclick: () => { f.cols.push({ id: newColId(), name: "" }); drawCols(); colBox.querySelector(".colrow:last-of-type input[type=text], .colrow:last-of-type input:not([type])")?.focus(); } }, "+ Add a column") : null);
    const drawChips = () => put(chips, ...f.binds.map((b) => h("span", { class: "bchip" }, b, h("button", { type: "button", "aria-label": `Remove ${b}`, onclick: () => { f.binds = f.binds.filter((x) => x !== b); drawChips(); } }, "×"))), f.binds.length ? null : h("span", { class: "hint", style: "margin:0" }, "None yet"));
    const addBind = (v) => { f.binds = normBinds([...f.binds, ...normBinds(v)]); drawChips(); };
    const bi = h("input", { class: "mono", placeholder: "Add an attribute, e.g. departmentname", "aria-label": "Add an attribute", spellcheck: "false", style: "width:260px" });
    attachSuggest(bi, () => SAVIYNT_ATTRIBUTES, { clearOnEsc: true, onPick: (v) => { bi.value = ""; addBind(v); } });
    bi.addEventListener("keydown", (e) => { if (e.key === "Enter" && bi.value.trim()) { e.preventDefault(); addBind(bi.value); bi.value = ""; } });
    const save = async () => { if (bi.value.trim()) { addBind(bi.value); bi.value = ""; }
      if (isNew) { const r = await addTable(f); if (r.msg !== "ok") { msg.textContent = r.msg; return; } cur = r.id; tableForm = null; addOpen = null; }
      else { const r = await updateTable(f.id, f); if (r !== "ok") { msg.textContent = r; return; } tableForm = null; }
      redraw(); };
    const del = async () => { const n = (await loadRef(f.id)).length; if (!confirm(`Delete the table ${f.title} and its ${n} value${n === 1 ? "" : "s"}? This can't be undone.`)) return; await removeTable(f.id); tableForm = null; cur = SECTIONS[0].id; redraw(); };
    put(bodyEl, h("div", { class: "head" }, h("span", { class: "label" }, isNew ? "New table" : "Edit table")),
      h("div", { class: "hint", style: "margin:0 0 10px" }, "Your own list of values. Name it, then choose the Saviynt attributes it belongs to: its values are suggested wherever one of those is a column or condition (User import CSV, Account import CSV, the Saviynt rule builder)."),
      h("label", { class: "fld" }, "Table name", h("div", {}, nm)),
      h("div", { class: "fld", style: "margin-top:10px" }, "Suggest for these attributes", chips, bi),
      h("div", { class: "fld", style: "margin-top:10px" }, "Columns", colBox,
        h("div", { class: "hint", style: "margin:6px 0 0" }, "Choose which column is the suggested value, and (optionally) which one is shown beside it as a hint. A column can also take its values from another table: typing there suggests that table's values, and ones that aren't in it are flagged. Tags stay as the filter column.")),
      msg, h("div", { class: "line", style: "margin-top:12px" }, h("button", { class: "btn primary", onclick: save }, isNew ? "Create table" : "Save"), h("button", { class: "btn", onclick: () => { tableForm = null; redraw(); } }, "Cancel"), h("span", { class: "spacer" }), isNew ? null : h("button", { class: "btn danger", onclick: del }, "Delete table")));
    drawChips(); drawCols(); setTimeout(() => nm.focus(), 0);
  }
  document.addEventListener("click", () => { if ((filterOpen || orderOpen) && root.isConnected) { filterOpen = false; orderOpen = false; drawBody(); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && (filterOpen || orderOpen) && root.isConnected) { filterOpen = false; orderOpen = false; drawBody(); } });
  root.append(topEl, bodyEl); root.toolbar = bar;
  loadSections().then(async (l) => { all = l; const r = await chrome.storage.local.get("refLast"); if (r.refLast && all.some((s) => s.id === r.refLast.id)) cur = r.refLast.id; redraw(); }).catch(redraw);
  try { chrome.storage.onChanged.addListener((c) => { if (c.savedRules && root.isConnected && !editing && !importOpen && !tableForm) redraw(); if (c.refLast && root.isConnected && c.refLast.newValue) { cur = c.refLast.newValue.id; tableForm = null; redraw(); } }); } catch {}
  return root;
}
