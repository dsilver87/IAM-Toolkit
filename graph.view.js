import { createDraft } from "./lib/drafts.js";
import { chip as toggleChip, segmented } from "./chips.js";
import { outputBar } from "./outputbar.js";
import { reorderBy, remapDepends } from "./lib/reorder.js";
import { sortable, altArrowMove, focusRow } from "./reorder.js";
import { undoBar } from "./undo.js";
import { fixBrackets, mixedLevels, outputSegments } from "./lib/groups.js";
import { createStatus, copyButton } from "./status.js";
import { h, clearable, createBuilder } from "./builder.js";
import { assembleWithGroups, bracketsBalanced } from "./lib/ruleAssembly.js";
import { highlightJson } from "./highlight.js";
import { createSavedList } from "./saved.js";
import { GRAPH_SNIPPETS, GRAPH_BATCH_SNIPPETS } from "./lib/snippets.js";
import {
  GRAPH_ENDPOINTS, GRAPH_FILTER_OPERATORS, parseGraphUrl, parseGraphBatch, GRAPH_LIST_OPS, buildGraphCondition, newGraphFilterRow,
  GRAPH_BATCH_METHODS, GRAPH_BATCH_LIMIT, GRAPH_BATCH_URLS, buildBatchPayload, newBatchRow, parseIdList, expandBatchTemplate, splitBatches, needsConsistencyLevelHeader,
} from "./lib/graph.js";

const sel = (opts, v, cb, cls = "") => h("select", { class: cls, onchange: (e) => cb(e.target.value) },
  opts.map((o) => { const [val, l] = Array.isArray(o) ? o : [o, o]; const el = h("option", { value: val }, l); if (val === v) el.selected = true; return el; }));
const txt = (v, ph, cb, cls = "mono val grow", extra = {}) => { const el = h("input", { class: cls, value: v, placeholder: ph, spellcheck: "false", oninput: (e) => cb(e.target.value), ...extra }); return extra.list ? clearable(el) : el; };
const copyBtn = (get, cls = "") => h("button", { class: "btn " + cls, onclick: (e) => { navigator.clipboard.writeText(get()); e.target.textContent = "Copied"; setTimeout(() => (e.target.textContent = "Copy"), 900); } }, "Copy");
const stepper = (label, value, onChange) => h("span", { class: "step" }, label,
  h("button", { class: "btn ic", onclick: () => onChange(Math.max(0, value - 1)) }, "−"), h("b", {}, String(value)), h("button", { class: "btn ic", onclick: () => onChange(value + 1) }, "+"));

const same = (a, b) => String(a) === String(b);
// Reorder helpers shared by the filter list and the batch list. `remap` (batch only) keeps "after #N" pointing at the same request.
function applyList(list, next, remap, snap) { if (snap) snap(); const before = list.slice(); list.splice(0, list.length, ...next); if (remap) remap(before, list); }
function moveRow(list, id, d, redraw, remap, host, act, snap) {
  const k = list.findIndex((r) => same(r.id, id)), j = k + d; if (k < 0 || j < 0 || j >= list.length) return;
  applyList(list, reorderBy(list, k, j, d > 0), remap, snap); redraw(); focusRow(host, id, act);
}
function rowShell(card, list, scope, id, redraw, remap, snap) {
  card.dataset.rid = String(id);
  card.querySelector(".line").prepend(sortable(card, { scope, getIndex: () => list.findIndex((r) => same(r.id, id)),
    onMove: (from, to, info) => { applyList(list, reorderBy(list, from, info.over, info.after), remap, snap); redraw(); } }));
  return card;
}
function rowActions(list, i, id, redraw, make, remap, snap) {
  const idx = () => list.findIndex((r) => same(r.id, id));
  return [
    h("button", { class: "btn ic", title: "Move up (Alt+↑)", "data-act": "up", disabled: i === 0, onclick: (e) => moveRow(list, id, -1, redraw, remap, e.currentTarget.closest(".panel"), "up", snap) }, "↑"),
    h("button", { class: "btn ic", title: "Move down (Alt+↓)", "data-act": "down", disabled: i === list.length - 1, onclick: (e) => moveRow(list, id, 1, redraw, remap, e.currentTarget.closest(".panel"), "down", snap) }, "↓"),
    h("button", { class: "btn ic", title: "Insert below", onclick: () => { const n = list.slice(); n.splice(idx() + 1, 0, make()); applyList(list, n, remap, snap); redraw(); } }, "+"),
    h("button", { class: "btn ic", title: "Delete", onclick: () => { applyList(list, list.filter((r) => !same(r.id, id)), remap, snap); redraw(); } }, "✕"),
  ];
}

// ---------------- Query builder ----------------
export function createGraphQueryView() {
  let draftQ;
  let filt, ready = false;
  let endpointId = "users", apiVersion = "v1.0", customPath = "", rows = [], orderBy = "", orderDir = "asc", top = "", count = false, expand = "", search = "", encoded = false;
  const selected = new Set();
  const ep = () => GRAPH_ENDPOINTS.find((e) => e.id === endpointId);
  const topEl = h("div", { class: "panel" }), selEl = h("div", { class: "panel" }), outEl = h("div", { class: "panel" });
  const urlPre = h("pre"), hdrEl = h("div"), noteEl = h("div", { class: "muted" }), propsEl = h("datalist", { id: "graph-props" });
  filt = createBuilder({
    id: "gfilter", embed: true, title: "$filter conditions", attrs: [], attrListId: "graph-props", joiners: ["and", "or"], newRow: newGraphFilterRow, patchRow: (n) => n, build: buildGraphCondition,
    onChange: (r) => { rows = r; if (ready) drawOut(); },
    renderFields(row, ctx, hh, select) {
      const list = GRAPH_LIST_OPS.has(row.op);
      const valueCtl = row.valueType === "bool" && !list ? select(["true", "false"], row.value === "false" ? "false" : "true", (v) => ctx.update({ value: v }), "grow")
        : hh("input", { class: "mono val grow", value: row.value, placeholder: list ? "val1,val2" : "value", spellcheck: "false", oninput: (e) => ctx.update({ value: e.target.value }) });
      return hh("div", {}, hh("div", { class: "line" }, select(GRAPH_FILTER_OPERATORS.map((o) => [o.id, o.label]), row.op, (v) => ctx.update({ op: v }, true), "grow"),
        list ? null : select(["string", "bool", "number"], row.valueType, (v) => ctx.update({ valueType: v }, true)), valueCtl));
    },
  });
  const drawProps = () => propsEl.replaceChildren(...ep().properties.map((pn) => h("option", { value: pn })));
  const filterStr = () => (rows.length ? assembleWithGroups(rows, buildGraphCondition) : "");
  const quoteSearch = () => (search.trim().startsWith('"') ? search.trim() : `"${search.trim()}"`);

  function buildUrl(enc) {
    const e = enc ? encodeURIComponent : (x) => x, path = ep().id === "custom" ? customPath : ep().path, p = [], f = filterStr();
    if (selected.size) p.push(`$select=${e([...selected].join(","))}`);
    if (f) p.push(`$filter=${e(f)}`);
    if (expand.trim()) p.push(`$expand=${e(expand.trim())}`);
    if (search.trim()) p.push(`$search=${e(quoteSearch())}`);
    if (orderBy) p.push(`$orderby=${e(`${orderBy} ${orderDir}`)}`);
    if (top) p.push(`$top=${e(top)}`);
    if (count) p.push("$count=true");
    return `https://graph.microsoft.com/${apiVersion}${path}${p.length ? "?" + p.join("&") : ""}`;
  }
  // The request URL with the $filter part coloured like the rule builders: bold and/or (red when mixed), coloured brackets.
  function drawUrl() {
    const url = buildUrl(encoded), f = filterStr(), e = encoded ? encodeURIComponent : (x) => x, tag = `$filter=${e(f)}`, at = f ? url.indexOf(tag) : -1;
    if (at < 0) { urlPre.textContent = url; return; }
    const segs = outputSegments(rows, buildGraphCondition).map((x) => (x.t === "text" ? document.createTextNode(e(x.s))
      : x.t === "op" ? h("span", { class: `op${x.bad ? " bad" : ""}` }, e(x.s)) : h("span", { class: `bk g${x.depth % 4}${x.bad ? " bad" : ""}` }, x.s)));
    urlPre.replaceChildren(document.createTextNode(url.slice(0, at) + "$filter="), ...segs, document.createTextNode(url.slice(at + tag.length)));
  }
  function drawOut() {
    draftQ?.save(buildUrl(false));
    drawUrl();
    hdrEl.replaceChildren(...(needsConsistencyLevelHeader(rows, count, search) ? [
      h("div", { class: "warn" }, "⚠ contains()/endsWith(), $count and $search require this header on the request:"),
      h("div", { class: "kv" }, h("span", { class: "b", style: "cursor:default;text-align:left" }, "ConsistencyLevel: eventual"), copyBtn(() => "ConsistencyLevel: eventual"))] : []));
    noteEl.textContent = encoded ? "Encoded: values are percent-encoded, so it's safe to paste into code (parameter names like $select and $filter stay unencoded on purpose). Copy and Save use this form."
      : "Readable: easy to check, but not safe to paste into code. Copy and Save use this form.";
  }
  function drawTop() {
    topEl.replaceChildren(...[h("div", { class: "label" }, "Endpoint"),
      h("div", { class: "line" },
        segmented([["v1.0", "v1.0"], ["beta", "beta"]], apiVersion, (v) => { apiVersion = v; drawTop(); drawOut(); }, "API version"),
        sel(GRAPH_ENDPOINTS.map((e) => [e.id, e.id === "custom" ? "Custom path…" : e.path]), endpointId, (v) => { endpointId = v; selected.clear(); drawTop(); drawSelect(); drawProps(); drawOut(); }, "grow")),
      ep().id === "custom" ? h("div", { class: "line" }, txt(customPath, "/me/messages", (v) => { customPath = v; drawOut(); })) : null,
      apiVersion === "beta" ? h("div", { class: "warn" }, "⚠ beta endpoints can change or be removed without notice — don't rely on them in production automation.") : null].filter(Boolean));
  }
  function drawSelect() {
    selEl.style.display = ep().properties.length ? "" : "none";
    selEl.replaceChildren(h("div", { class: "label" }, "$select fields"),
      h("div", { class: "tg" }, ep().properties.map((pn) => h("button", { class: selected.has(pn) ? "on" : "", onclick: (e) => { selected.has(pn) ? selected.delete(pn) : selected.add(pn); e.target.classList.toggle("on"); drawOut(); } }, pn))));
  }
  const optsEl = h("div", { class: "panel" });
  const drawOpts = () => optsEl.replaceChildren(
    h("div", { class: "label" }, "$expand"), h("div", { class: "line" }, txt(expand, "manager,memberOf", (v) => { expand = v; drawOut(); })),
    h("div", { class: "label", style: "margin-top:8px" }, "$search"), h("div", { class: "line" }, txt(search, "displayName:Doe", (v) => { search = v; drawOut(); })),
    h("div", { class: "hint", style: "margin-top:4px" }, "$search is quoted automatically if you don't add quotes yourself."),
    h("div", { class: "label", style: "margin-top:8px" }, "$orderby"),
    h("div", { class: "line" }, txt(orderBy, "property", (v) => { orderBy = v; drawOut(); }), segmented([["asc", "Ascending"], ["desc", "Descending"]], orderDir, (v) => { orderDir = v; drawOut(); }, "Order direction")),
    h("div", { class: "label", style: "margin-top:8px" }, "$top"),
    h("div", { class: "line" }, txt(top, "e.g. 50", (v) => { top = v; drawOut(); }, "mono val grow", { type: "number", min: "1" })),
    h("div", { class: "line", style: "margin-top:8px" }, toggleChip("Include $count=true", count, (v) => { count = v; drawOut(); })));
  drawOpts();
  const encSw = h("div", { class: "segmented", role: "group", "aria-label": "Show URL as" },
    ...[["Readable", false], ["Encoded", true]].map(([l, v]) => h("button", { class: encoded === v ? "on" : "", "aria-pressed": String(encoded === v),
      onclick: (e) => { encoded = v; [...e.currentTarget.parentNode.children].forEach((b, i) => { const on = (i === 1) === encoded; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }); drawOut(); } }, l)));
  const loadQuery = (text, quiet) => {
    const r = parseGraphUrl(text);
    if (r.error) { noteEl.textContent = r.error; return; }
    ({ apiVersion, endpointId, customPath, orderBy, orderDir, top, count, expand, search } = r);
    filt.setRows(r.rows); selected.clear(); r.select.forEach((x) => selected.add(x));
    drawTop(); drawSelect(); drawProps(); drawOpts(); drawOut();
    if (r.notes.length) noteEl.textContent = r.notes.join(" ");
    if (!quiet) topEl.scrollIntoView({ block: "start" });
  };
  draftQ = createDraft("graph-query", (t) => loadQuery(t, true));
  const savedQ = createSavedList("graph-query", "Saved queries", loadQuery);
  const statusQ = createStatus(), copyStatQ = createStatus();
  const saveBtn = h("button", { class: "btn", onclick: () => { savedQ.save(buildUrl(encoded)); statusQ.show("Saved", { kind: "neu", ttl: 2000 }); } }, "Save");
  outEl.append(outputBar({ label: "Generated request URL", lead: [h("span", { class: "hint", style: "margin:0" }, "Show as"), encSw], get: () => buildUrl(encoded), send: false, status: statusQ, what: "the request URL", copyTitle: "Copy the request URL" }), urlPre, hdrEl, noteEl);
  drawTop(); drawSelect(); drawProps(); ready = true; drawOut();
  const rootQ = h("div", {}, propsEl, topEl, selEl, filt, optsEl, outEl);
  rootQ.rail = { label: "Saved items", saved: [savedQ.el], saveCopy: (t, n) => savedQ.save(t, n), snippets: GRAPH_SNIPPETS.map((s) => ({ name: s.name, text: assembleWithGroups(s.rows.map((r) => newGraphFilterRow(r)), buildGraphCondition),
    load: () => filt.setRows(s.rows.map((r) => newGraphFilterRow(r))) })) };
  rootQ.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, filt.undoEl, statusQ.el, h("span", { class: "spacer" }), saveBtn);
  return rootQ;
}

// ---------------- Batch builder ----------------
export function createGraphBatchView() {
  let rows = [], draftB;
  const undoB = undoBar({ get: () => rows, set: (s) => { rows = s; }, redraw: () => drawRows() });
  const rowsEl = h("div", { class: "panel" }), outPre = h("pre"), warnEl = h("div");
  const bodyMethods = ["POST", "PATCH", "PUT"];
  const compute = () => buildBatchPayload(rows);
  function drawOut() {
    const { errs, json, count } = compute();
    draftB?.save(count ? json : "");
    outPre.replaceChildren(...highlightJson(json)); outPre.dataset.json = json;
    warnEl.replaceChildren(
      ...(count > GRAPH_BATCH_LIMIT ? [h("div", { class: "err" }, `⚠ ${count} requests — Graph's JSON batching limit is ${GRAPH_BATCH_LIMIT} per batch. Split into multiple batches.`)] : []),
      ...(Object.keys(errs).length ? [h("div", { class: "err" }, "⚠ One or more request bodies aren't valid JSON — fix them to include them in the output.")] : []));
    rowsEl.querySelectorAll("[data-err]").forEach((el) => { el.textContent = errs[el.dataset.err] || ""; });
  }
  function drawRows() {
    rowsEl.replaceChildren(h("div", { class: "head" }, h("span", { class: "label" }, "Batch requests"), h("span", { class: "spacer" }),
      h("button", { class: "btn", onclick: () => { undoB.snap(); rows.push(newBatchRow()); drawRows(); } }, "+ Add request")),
      ...rows.map((row, i) => {
        const upd = (patch, rr = false) => { undoB.snap("u:" + row.id); Object.assign(row, patch); rr ? drawRows() : drawOut(); };
        const deps = [["", "no dependsOn"], ...rows.map((r, k) => [String(k + 1), `after #${k + 1}`]).filter((_, k) => k !== i)];
        return rowShell(h("div", { class: "row" },
          h("div", { class: "line" }, h("span", { class: "hint", style: "width:24px" }, `#${i + 1}`), sel(GRAPH_BATCH_METHODS, row.method, (v) => upd({ method: v }, true)),
            txt(row.url, "/users/{id}/memberOf", (v) => upd({ url: v }), "mono grow", { list: "graph-batch-urls" })),
          h("div", { class: "line" }, sel(deps, row.dependsOn, (v) => upd({ dependsOn: v }), "grow")),
          bodyMethods.includes(row.method) ? h("div", {}, h("textarea", { rows: 3, style: "width:100%;margin-top:5px", spellcheck: "false", placeholder: '{ "displayName": "New name" }', oninput: (e) => upd({ body: e.target.value }) }, row.body),
            h("div", { class: "err", "data-err": row.id })) : null,
          h("div", { class: "line" }, h("span", { class: "spacer" }), ...rowActions(rows, i, row.id, drawRows, newBatchRow, remapDepends, undoB.snap))), rows, "batch", row.id, drawRows, remapDepends, undoB.snap);
      }), warnEl);
    drawOut();
  }
  draftB = createDraft("graph-batch", (text) => { const r = parseGraphBatch(text); if (!r.error && r.rows.length) { rows = r.rows; drawRows(); } });
  if (!rows.length) rows.push(newBatchRow());
  altArrowMove(rowsEl, (rid, d) => moveRow(rows, rid, d, drawRows, remapDepends, rowsEl, null, undoB.snap));
  undoB.keys(rowsEl);
  drawRows();
  const savedB = createSavedList("graph-batch", "Saved batches", (text) => {
    const r = parseGraphBatch(text);
    if (r.error) { warnEl.replaceChildren(h("div", { class: "err" }, r.error)); return; }
    undoB.snap(); rows = r.rows; drawRows(); rowsEl.scrollIntoView({ block: "start" });
  });
  const statusB = createStatus();
  const urlList = h("datalist", { id: "graph-batch-urls" }, GRAPH_BATCH_URLS.map((u) => h("option", { value: u })));
  const importTa = h("textarea", { rows: 6, style: "width:100%", spellcheck: "false", placeholder: '{ "requests": [ { "id": "1", "method": "GET", "url": "/users/{id}" } ] }' });
  const importBox = h("div", { class: "panel", hidden: true }, h("div", { class: "head" }, h("span", { class: "label" }, "Import an existing batch")),
    h("div", { class: "hint" }, "Paste a $batch JSON body. It replaces the requests below (Undo brings them back)."), importTa,
    h("div", { class: "line", style: "margin-top:6px" }, h("button", { class: "btn primary", onclick: () => {
      const r = parseGraphBatch(importTa.value);
      if (r.error) { statusB.show(r.error, { kind: "bad", ttl: 4000 }); return; }
      undoB.snap(); rows = r.rows.length ? r.rows : [newBatchRow()]; drawRows(); importTa.value = ""; importBox.hidden = true;
      statusB.show(`Imported ${r.rows.length} request${r.rows.length === 1 ? "" : "s"}`, { kind: "ok", ttl: 3000 });
    } }, "Import"), h("button", { class: "btn", onclick: () => { importBox.hidden = true; } }, "Cancel")));
  // ---- repeat one request for a list of IDs ----
  let bm = "GET", bu = "", bb = "", bl = "";
  const bulkInfo = h("div", { class: "hint", style: "margin-top:6px" }), bulkOut = h("div");
  const bulkBodyTa = h("textarea", { rows: 3, style: "width:100%;margin-top:6px", spellcheck: "false", placeholder: '{ "@odata.id": "https://graph.microsoft.com/v1.0/directoryObjects/{id}" }', oninput: (e) => { bb = e.target.value; bulkDraw(); } });
  const bulkListTa = h("textarea", { rows: 5, style: "width:100%;margin-top:6px", spellcheck: "false", placeholder: "3f1c9a2e-8d41-4b7a-9c10-1a2b3c4d5e6f\njo.smith@example.edu.au", oninput: (e) => { bl = e.target.value; bulkDraw(); } });
  const bulkMethod = sel(GRAPH_BATCH_METHODS, bm, (v) => { bm = v; bulkDraw(); });
  const bulkUrl = txt(bu, "/users/{id}/memberOf", (v) => { bu = v; bulkDraw(); }, "mono grow", { list: "graph-batch-urls" });
  const bulkExpand = () => { const { ids, dupes } = parseIdList(bl); return { ids, dupes, made: expandBatchTemplate({ method: bm, url: bu, body: bb, ids }) }; };
  function bulkDraw() {
    const { ids, dupes, made } = bulkExpand(), batches = splitBatches(made), n = ids.length;
    bulkBodyTa.style.display = bodyMethods.includes(bm) ? "" : "none";
    const noToken = !(bu + bb).includes("{id}");
    bulkInfo.textContent = (n ? `${n} ID${n === 1 ? "" : "s"} → ${n} request${n === 1 ? "" : "s"}` : "Paste a list of IDs") + (dupes ? `, ${dupes} duplicate${dupes === 1 ? "" : "s"} removed` : "")
      + (batches.length > 1 ? ` → ${batches.length} batches of up to ${GRAPH_BATCH_LIMIT}` : "") + (n && noToken ? ". ⚠ No {id} in the URL or body, so every request would be identical" : "");
    bulkOut.replaceChildren(...(batches.length > 1 ? batches.map((b, k) => { const json = buildBatchPayload(b.map((r) => newBatchRow(r))).json;
      return h("div", { class: "panel", style: "margin-top:8px" }, h("div", { class: "head" }, h("span", { class: "label" }, `Batch ${k + 1} of ${batches.length} (${b.length} requests)`), h("span", { class: "spacer" }), copyBtn(() => json, "primary")), h("pre", {}, ...highlightJson(json))); }) : []));
  }
  function bulkApply(replace) {
    const { ids, made } = bulkExpand();
    if (!ids.length) { statusB.show("Paste some IDs first", { kind: "bad", ttl: 3000 }); return; }
    if (!bu.trim()) { statusB.show("Enter a URL with {id} in it", { kind: "bad", ttl: 3000 }); return; }
    const keep = replace ? [] : rows.filter((r) => r.url.trim());
    if (keep.length + made.length > GRAPH_BATCH_LIMIT) { statusB.show(`${keep.length + made.length} requests is more than one batch (${GRAPH_BATCH_LIMIT}). Copy the batches below instead.`, { kind: "bad", ttl: 5000 }); return; }
    undoB.snap(); rows = keep.concat(made.map((r) => newBatchRow(r))); drawRows();
    statusB.show(`${replace ? "Replaced with" : "Added"} ${made.length} request${made.length === 1 ? "" : "s"}`, { kind: "ok", ttl: 3000 });
  }
  const bulkBox = h("div", { class: "panel", hidden: true }, h("div", { class: "head" }, h("span", { class: "label" }, "Repeat one request for a list of IDs")),
    h("div", { class: "hint" }, "{id} in the URL (and body) is replaced with each value. Object IDs and UPNs both work."),
    h("div", { class: "line", style: "margin-top:6px" }, bulkMethod, bulkUrl), bulkBodyTa,
    h("div", { class: "hint", style: "margin-top:8px" }, "List (object IDs or UPNs, one per line)"), bulkListTa, bulkInfo,
    h("div", { class: "line", style: "margin-top:6px" }, h("span", { class: "spacer" }), h("button", { class: "btn", onclick: () => bulkApply(false) }, "Add to requests"), h("button", { class: "btn primary", onclick: () => bulkApply(true) }, "Replace requests")), bulkOut);
  bulkDraw();
  const rootB = h("div", {}, urlList, importBox, bulkBox, rowsEl, h("div", { class: "panel" },
    h("div", { class: "head" }, h("span", { class: "label" }, "Generated batch payload")),
    h("div", { class: "hint" }, "POST to https://graph.microsoft.com/v1.0/$batch with this as the body."), outPre));
  rootB.rail = { label: "Saved items", saved: [savedB.el], saveCopy: (t, n) => savedB.save(t, n),
    snippets: GRAPH_BATCH_SNIPPETS.map((s) => ({ name: s.name, text: buildBatchPayload(s.rows.map((r) => newBatchRow(r))).json, preview: s.rows.map((r) => `${r.method || "GET"} ${r.url}`).join("\n"),
      load: () => { undoB.snap(); rows = s.rows.map((r) => newBatchRow(r)); drawRows(); statusB.show("Loaded " + s.name, { kind: "neu", ttl: 2500 }); } })) };
  rootB.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, h("button", { class: "btn", onclick: () => { importBox.hidden = !importBox.hidden; if (!importBox.hidden) importTa.focus(); } }, "Import existing batch…"), h("button", { class: "btn", onclick: () => { bulkBox.hidden = !bulkBox.hidden; if (!bulkBox.hidden) bulkListTa.focus(); } }, "Repeat for a list…"), h("button", { class: "btn", title: "Remove every request (Undo brings them back)", onclick: () => { undoB.snap(); rows = [newBatchRow()]; drawRows(); } }, "Clear all"), undoB.el, statusB.el, h("span", { class: "spacer" }),
    h("button", { class: "btn", onclick: () => { savedB.save(outPre.dataset.json || ""); statusB.show("Saved", { kind: "neu", ttl: 2000 }); } }, "Save"), copyButton(statusB, () => outPre.dataset.json || "", { title: "Copy the batch payload" }));
  return rootB;
}
