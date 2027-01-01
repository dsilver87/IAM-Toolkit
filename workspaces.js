// Workspaces dialog: save what is typed into the tools you have opened, and come back to it later.
// Text boxes, inputs, drop-downs and tick boxes are saved. Passwords, file pickers and the on/off chips are not.
import { h } from "./builder.js";
import { createStatus } from "./status.js";
import { moreMenu } from "./moremenu.js";
import { cleanWorkspaces, cleanWsName, limitViews, matchFields, MAX_WS, NO_SAVE } from "./lib/workspaces.js";

const SKIP = "input[type=password],input[type=file],input[type=button],input[type=submit],input[type=reset],input[type=color],input[type=range],input[type=hidden],input[type=image]";
const controls = (root) => [...root.querySelectorAll("textarea,input,select")];
const sig = (el) => `${el.tagName.toLowerCase()}|${el.type || ""}|${el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.name || ""}`.slice(0, 80);
const KEY = "workspaces";
const today = () => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

export function captureView(root) {
  const out = [];
  controls(root).forEach((el, i) => {
    if (el.matches(SKIP) || el.readOnly) return;   // read-only boxes hold results (such as generated passwords), not input
    if (el.type === "checkbox" || el.type === "radio") { if (el.checked !== el.defaultChecked) out.push({ i, s: sig(el), v: el.checked }); }
    else if (el.tagName === "SELECT") { const d = [...el.options].findIndex((o) => o.defaultSelected); if (el.selectedIndex !== (d < 0 ? 0 : d)) out.push({ i, s: sig(el), v: el.value }); }
    else if (el.value !== "" && el.value !== el.defaultValue) out.push({ i, s: sig(el), v: el.value });
  });
  root.querySelectorAll("button.pill[data-def]").forEach((el, j) => { const on = el.getAttribute("aria-pressed") === "true"; if (on !== (el.dataset.def === "1")) out.push({ i: j, s: "pill|" + el.textContent.trim().slice(0, 60), v: on }); });
  return out;
}
export function restoreView(root, fields) {
  const cur = controls(root).map((el) => ({ s: el.matches(SKIP) ? "" : sig(el) })), els = controls(root);
  let n = 0;
  const pills = [...root.querySelectorAll("button.pill[data-def]")], pf = fields.filter((x) => x.s.startsWith("pill|")), ff = fields.filter((x) => x.s && !x.s.startsWith("pill|"));
  for (const { f, index } of matchFields(pf, pills.map((el) => ({ s: "pill|" + el.textContent.trim().slice(0, 60) })))) { const el = pills[index]; if ((el.getAttribute("aria-pressed") === "true") !== f.v) el.click(); n++; }
  for (const { f, index } of matchFields(ff, cur)) {
    const el = els[index]; if (!el) continue;
    if (typeof f.v === "boolean") { el.checked = f.v; el.dispatchEvent(new Event("change", { bubbles: true })); }
    else { el.value = f.v; el.dispatchEvent(new Event("input", { bubbles: true })); if (el.tagName === "SELECT") el.dispatchEvent(new Event("change", { bubbles: true })); }
    n++;
  }
  return n;
}

// api: { tools: [{id,name}], made: { id: viewElement }, current(): id, ensure(id): view, open(id) }
export function initWorkspaces(dlg, api) {
  const body = h("div", { class: "wsbody" });
  const st = createStatus();
  let list = [], renaming = null;
  const load = async () => { try { list = cleanWorkspaces((await chrome.storage.local.get(KEY))[KEY]); } catch { list = []; } };
  const save = async () => { try { await chrome.storage.local.set({ [KEY]: list }); } catch {} };
  const toolName = (id) => (api.tools.find((t) => t.id === id) || {}).name || id;

  function snapshot() {
    const views = {};
    for (const [id, v] of Object.entries(api.made)) { if (NO_SAVE.includes(id)) continue; const f = captureView(v); if (f.length) views[id] = f; }
    return limitViews(views);
  }
  const counts = (w) => { const n = Object.values(w.views).reduce((a, fs) => a + fs.length, 0), t = Object.keys(w.views).length; return `${t} tool${t === 1 ? "" : "s"}, ${n} field${n === 1 ? "" : "s"}`; };

  async function draw() {
    await load();
    const name = h("input", { type: "text", placeholder: "Name, e.g. Term 1 leavers", "aria-label": "Workspace name", maxlength: "40", spellcheck: "false" });
    const add = async (nm, replace) => {
      nm = cleanWsName(nm); if (!nm) { st.show("Give it a name first", { kind: "bad", ttl: 3000 }); return; }
      const i = list.findIndex((w) => w.name.toLowerCase() === nm.toLowerCase());
      if (i >= 0 && !replace) { st.show(`"${nm}" already exists. Use Update on it instead`, { kind: "bad", ttl: 4000 }); return; }
      if (i < 0 && list.length >= MAX_WS) { st.show(`Up to ${MAX_WS} workspaces. Delete one first`, { kind: "bad", ttl: 4000 }); return; }
      const { views, skipped } = snapshot(), w = { name: i >= 0 ? list[i].name : nm, tool: api.current(), saved: today(), views };
      if (i >= 0) list[i] = w; else list.push(w);
      await save(); await draw();
      st.show(`✓ Saved "${w.name}" (${counts(w)})${skipped ? `. ${skipped} large field${skipped === 1 ? " was" : "s were"} left out` : ""}`, { kind: "ok", ttl: 5000 });
    };
    name.addEventListener("keydown", (e) => { if (e.key === "Enter") add(name.value, false); });
    const renameRow = (w) => { const inp = h("input", { type: "text", value: w.name, maxlength: "40", "aria-label": "New name", spellcheck: "false" }); const go = () => rename(w, inp.value); inp.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); else if (e.key === "Escape") { e.stopPropagation(); renaming = null; draw(); } }); setTimeout(() => { inp.focus(); inp.select(); }, 0); return h("div", { class: "wsrow" }, h("div", { class: "wst" }, inp), h("button", { class: "btn pri", onclick: go }, "Rename"), h("button", { class: "btn", onclick: () => { renaming = null; draw(); } }, "Cancel")); };
    const rows = list.length ? list.map((w) => w.name === renaming ? renameRow(w) : h("div", { class: "wsrow" },
      h("div", { class: "wst" }, h("b", {}, w.name), h("span", { class: "hint" }, `${toolName(w.tool)} · ${counts(w)}${w.saved ? " · " + w.saved : ""}`)),
      h("button", { class: "btn pri", onclick: () => openWs(w) }, "Open"),
      moreMenu([["Update with what is on screen now", false, () => add(w.name, true)], ["Rename…", false, () => { renaming = w.name; draw(); }], null, ["Delete", false, () => remove(w)]])))
      : [h("div", { class: "hint wsempty" }, "Nothing saved yet. Set up your tools the way you want, then save a workspace to come back to it later.")];
    body.replaceChildren(
      h("p", { class: "hint" }, "A workspace saves what is typed into the tools you have opened this session, and the tool you are on. Passwords are not saved."),
      h("div", { class: "line" }, name, h("button", { class: "btn", onclick: () => add(name.value, false) }, "Save current")),
      h("div", { class: "wslist" }, ...rows),
      h("div", { class: "line" }, st.el, h("span", { class: "spacer" }), h("button", { class: "btn", onclick: () => dlg.close() }, "Close")));
  }
  async function openWs(w) {
    let filled = 0;
    for (const [id, fields] of Object.entries(w.views)) { if (!api.tools.some((t) => t.id === id)) continue; const v = api.ensure(id); if (v) filled += restoreView(v, fields); }
    dlg.close(); api.open(api.tools.some((t) => t.id === w.tool) ? w.tool : null);
  }
  async function rename(w, value) {
    const nm = cleanWsName(value); if (!nm) return;
    if (nm !== w.name) {
      if (list.some((x) => x !== w && x.name.toLowerCase() === nm.toLowerCase())) { st.show(`"${nm}" already exists`, { kind: "bad", ttl: 3000 }); return; }
      w.name = nm; await save();
    }
    renaming = null; await draw();
  }
  async function remove(w) {
    const prev = list.slice(); list = list.filter((x) => x !== w); await save(); await draw();
    st.show(`Deleted "${w.name}"`, { kind: "neu", undo: async () => { list = prev; await save(); await draw(); } });
  }
  dlg.replaceChildren(h("h2", { class: "stitle" }, "Workspaces"), body);
  return { names: async () => { await load(); return list.map((w) => w.name); }, openNamed: async (nm) => { await load(); const w = list.find((x) => x.name === nm); if (w) await openWs(w); }, open: async () => { st.clear(); renaming = null; await draw(); dlg.showModal(); } };
}
