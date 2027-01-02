import { SAVIYNT_SNIPPETS, ENTRA_USER_SNIPPETS, ENTRA_DEVICE_SNIPPETS } from "./lib/snippets.js";
import { h, createBuilder } from "./builder.js";
import { migrateStorage } from "./lib/schema.js";
import { initWorkspaces } from "./workspaces.js";
import { ID_ALIASES } from "./lib/workspaces.js";
import { cleanWorkflows, STARTER_WORKFLOWS } from "./lib/workflows.js";
import { setSendHook } from "./sendto.js";
import { BUILD_DATE } from "./buildinfo.js";
import { createGraphQueryView, createGraphBatchView } from "./graph.view.js";
import { createGuidView, createSidView, createUacView } from "./identity.view.js";
import { createCronView } from "./cron.view.js";
import { createTimeView } from "./time.view.js";
import { createJwtView } from "./jwt.view.js";
import { createPasswordView } from "./password.view.js";
import { createSaviyntCsvView } from "./csv.view.js";
import { createGroupCsvView } from "./groupcsv.view.js";
import { createMergeCsvView } from "./mergecsv.view.js";
import { createAccountCsvView } from "./accountcsv.view.js";
import { createWorkflowsView } from "./workflows.view.js";
import { createListsView, createEncodeView, createDiffView, createJsonView } from "./tools.view.js";
import { renderSettings } from "./settings.js";
import { createReferenceView } from "./reference.view.js";
import { suggestRef } from "./refsuggest.js";
import { createAnalyticsView } from "./analytics.view.js";

// ---- header: settings menu ----
const menu = document.getElementById("menu"), cog = document.getElementById("cog");
const closeMenu = () => (menu.hidden = true);
cog.addEventListener("click", (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; });
document.addEventListener("click", closeMenu);
document.addEventListener("keydown", (e) => e.key === "Escape" && closeMenu());
const settingsDlg = document.getElementById("settings");
async function openSettings() { await renderSettings(document.getElementById("settingsBody"), { onDone: () => settingsDlg.close() }); settingsDlg.showModal(); { const t = settingsDlg.querySelector(".stitle"); t.tabIndex = -1; t.focus(); } }
document.getElementById("mReference").addEventListener("click", () => { closeMenu(); go("reference"); });
document.getElementById("mSettings").addEventListener("click", () => { closeMenu(); openSettings(); });
document.getElementById("mGuide").addEventListener("click", () => { closeMenu(); chrome.tabs.create({ url: chrome.runtime.getURL("guide.html") }); });
const mNew = document.getElementById("mNew");
mNew.addEventListener("click", () => { closeMenu(); chrome.tabs.create({ url: chrome.runtime.getURL("whatsnew.html") }); cog.classList.remove("update-dot"); mNew.classList.remove("update-dot"); });
chrome.storage.local.get("lastSeenVersion").then((r) => { if (r.lastSeenVersion !== chrome.runtime.getManifest().version) cog.classList.add("update-dot"), mNew.classList.add("update-dot"); }).catch(() => {});
const aboutDlg = document.getElementById("about");
document.getElementById("mAbout").addEventListener("click", () => {
  closeMenu();
  document.getElementById("aboutVer").textContent = `Version ${chrome.runtime.getManifest().version} · Updated ${BUILD_DATE}`;
  aboutDlg.showModal();
});
document.getElementById("aboutClose").addEventListener("click", () => aboutDlg.close());

import {
  SAVIYNT_ATTRIBUTES, OPERATORS, operatorsForSaviyntAttr, NEEDS_VALUE, DATE_OPS, DATE_MODES,
  dateValueFor, buildCondition, newRuleRow, parseSaviyntAtom, SAVIYNT_ATOM_RE, isSaviyntGuiRule, parseSaviyntGuiRule, saviyntNeedsWrap, saviyntImplicitWrap,
} from "./lib/saviyntRule.js";
import { entraTips } from "./lib/entraTips.js";
import { installA11y } from "./a11y.js";
import { installShortcuts } from "./shortcuts.js";
import { initTour } from "./tour.js";
import { startAuto as startSyncFolder } from "./syncfolder.js";
import {
  ENTRA_RULE_LIMIT, ENTRA_BUILDER_EXPR_LIMIT, ENTRA_ATTRIBUTES, DEVICE_ATTRIBUTES, DEVICE_VALUE_HINTS, entraAtomRe, ENTRA_OPERATORS, LIST_OPS,
  entraAttrType, operatorsForEntraAttr, formatEntraValue, newEntraRow, parseEntraAtom, ENTRA_ATOM_RE,
  buildEntraCondition, entraNeedsWrap, entraImplicitWrap,
} from "./lib/entraRule.js";

const inp = (props) => h("input", { class: "mono val grow", spellcheck: "false", ...props });

const saviynt = () => createBuilder({
  id: "saviynt", title: "Advance Config conditions", outputLabel: "Generated Advance Config query",
  attrs: SAVIYNT_ATTRIBUTES, attrListId: "sav-attrs", joiners: ["AND", "OR"], newRow: newRuleRow, build: buildCondition,
  needsWrap: saviyntNeedsWrap, implicitWrap: saviyntImplicitWrap, snippets: SAVIYNT_SNIPPETS,
  patchRow(next, patch) {
    if (patch.attr !== undefined) {
      const valid = operatorsForSaviyntAttr(next.attr);
      if (!valid.some((o) => o.id === next.op)) next.op = valid[0]?.id ?? next.op;
    }
    return next;
  },
  importCfg: { placeholder: "Advance Config: (##a.customproperty14 isupdated##) AND a.username = 'jdoe'\nSaviynt GUI rule: ( Users.username is updated ) AND Users.employeeType =Student", atomParser: parseSaviyntAtom,
    detect: isSaviyntGuiRule, parseAll: parseSaviyntGuiRule,
    joinerRe: /AND|OR/i, atomRe: SAVIYNT_ATOM_RE, normalizeJoiner: (j) => (j || "AND").toUpperCase() },
  renderFields(row, ctx, h, select) {
    const ops = operatorsForSaviyntAttr(row.attr).map((o) => [o.id, o.label]);
    const lines = [h("div", { class: "line" },
      select(ops, row.op, (v) => ctx.update({ op: v }, true), "grow"),
      DATE_OPS.has(row.op) ? select(DATE_MODES.map((m) => [m.id, m.label]), row.dateMode, (v) => ctx.update({ dateMode: v }, true))
        : NEEDS_VALUE.has(row.op) ? ((x) => suggestRef(x, row.attr, { list: ["in", "notin"].includes(row.op) }))(inp({ value: row.value, placeholder: ["in", "notin"].includes(row.op) ? "val1,val2" : "value", oninput: (e) => ctx.update({ value: e.target.value }) }))
        : h("span", { class: "hint" }, "—"))];
    if (DATE_OPS.has(row.op)) {
      const f = [];
      if (["daysFrom", "daysAgo"].includes(row.dateMode)) f.push(h("input", { type: "number", min: 0, value: row.dateDays, style: "width:64px", oninput: (e) => ctx.update({ dateDays: e.target.value }) }), h("span", { class: "hint" }, "days"));
      if (row.dateMode === "specific") f.push(h("input", { type: "date", value: row.dateValue, oninput: (e) => ctx.update({ dateValue: e.target.value }) }));
      if (row.dateMode === "custom") f.push(inp({ value: row.value, placeholder: "curdate() / adddate(curdate(),21) / a.otherfield", oninput: (e) => ctx.update({ value: e.target.value }) }));
      lines.push(h("div", { class: "line" }, ...f, h("span", { class: "hint" }, "→ " + dateValueFor(row))));
    }
    return h("div", {}, ...lines);
  },
  footer: "Attribute names are case-sensitive in Saviynt's Advance Config. userkey isn't supported — use username. Tick conditions and press Group selected to bracket them.",
});

const entraBuilder = (obj) => { const dev = obj === "device"; return createBuilder({
  id: dev ? "entra-device" : "entra", snippets: dev ? ENTRA_DEVICE_SNIPPETS : ENTRA_USER_SNIPPETS, title: "Rule expressions", outputLabel: dev ? "Generated device membership rule" : "Generated membership rule", limit: ENTRA_RULE_LIMIT,
  attrs: dev ? DEVICE_ATTRIBUTES : ENTRA_ATTRIBUTES, attrListId: dev ? "entd-attrs" : "ent-attrs", joiners: ["-and", "-or"], newRow: newEntraRow, build: (r) => buildEntraCondition(r, obj),
  needsWrap: entraNeedsWrap, implicitWrap: entraImplicitWrap,
  patchRow(next, patch) {
    if (patch.attr !== undefined) {
      const type = entraAttrType(next.attr);
      const valid = operatorsForEntraAttr(next.attr);
      if (!valid.some((o) => o.id === next.op)) next.op = valid[0]?.id ?? next.op;
      if (type === "boolean") next.valueType = "bool";
      else if (type === "date") { if (next.valueType !== "now") next.valueType = "date"; }
      else if (["bool", "date", "now"].includes(next.valueType) || type !== "string") next.valueType = "string";
    }
    if (next.valueType === "null" && !["eq", "ne"].includes(next.op)) next.valueType = "string";
    return next;
  },
  importCfg: { placeholder: dev ? '(device.deviceOSType -eq "Windows") -and (device.deviceOwnership -eq "Company")' : '(user.accountEnabled -eq true) -and (user.department -eq "Sales")',
    atomParser: (t) => parseEntraAtom(t, obj), joinerRe: /-and|-or/i, atomRe: entraAtomRe(obj), normalizeJoiner: (j) => (j || "-and").toLowerCase(),
    precheck: (t) => (dev ? /(?:^|[\s(])user\.\w+\s+-/i.test(t) && "This looks like a user rule (user.…). Use the Entra user rule builder — a rule can't mix users and devices."
      : /(?:^|[\s(])device\.\w+\s+-/i.test(t) && "This looks like a device rule (device.…). Use the Entra device rule builder — a rule can't mix users and devices.") || "" },
  extraChecks: (rows, g) => [
    ...(g.length > ENTRA_RULE_LIMIT ? [{ err: true, text: "Exceeds Entra's 3072-character rule limit." }] : []),
    ...(dev ? [{ text: "ℹ Microsoft's portal rule builder doesn't support device rules — paste this into the rule syntax text box." }] : []),
    ...(!dev && rows.length > ENTRA_BUILDER_EXPR_LIMIT ? [{ text: `⚠ ${rows.length} expressions — the Entra portal's visual builder supports 5; paste into the text box editor.` }] : []),
    ...(rows.some((r) => r.attr === "memberOf") ? [{ text: "⚠ memberOf: Microsoft marks this as preview and says an earlier memberOf preview was deprecated — confirm it works in your tenant before relying on it." }] : []),
    ...(dev && rows.some((r) => /^deviceOwnership$/i.test(r.attr) && /^corporate$/i.test((r.value || "").trim())) ? [{ text: "⚠ deviceOwnership uses Company, not Corporate (Intune shows Corporate, but the group rule value is Company)." }] : []),
    ...(dev && rows.some((r) => /^systemLabels$/i.test(r.attr)) ? [{ text: "ℹ systemLabels is read-only (set by Intune tagging). Microsoft's example uses -startsWith \"M365Managed\"." }] : []),
    ...(!dev && rows.some((r) => r.attr === "employeeHireDate") ? [{ text: "ℹ employeeHireDate is a preview property. Dates are written as UTC timestamps (yyyy-mm-ddT00:00:00Z)." }] : []),
    ...(() => { const t = entraTips(rows); return t.length ? [{ heading: `Efficiency tips (${t.length}) — from Microsoft's guidance on simpler rules` }, ...t.map((x) => ({ ...x, tip: true }))] : []; })(),
  ],
  // NOT, any/all and the type tag sit beside the attribute name so each condition is two lines, like Saviynt.
  rowExtras(row, ctx, h, select) {
    const type = entraAttrType(row.attr), list = LIST_OPS.has(row.op);
    const not = h("button", { type: "button", class: "pill" + (row.negate ? " on" : ""), "aria-pressed": String(!!row.negate), title: "Wrap this condition in -not ( )", onclick: (e) => { const v = !row.negate; e.currentTarget.classList.toggle("on", v); e.currentTarget.setAttribute("aria-pressed", String(v)); ctx.update({ negate: v }); } }, "NOT");
    const quant = select([["any", "any item"], ["all", "all items"]], row.quant || "any", (v) => ctx.update({ quant: v }));
    const kinds = ["eq", "ne"].includes(row.op) ? ["string", "number", "null"] : ["string", "number"];
    if (type === "plans") return [quant, not];
    if (type === "memberOf" || type === "collection") return [quant, not];
    if (type === "date") return [not];
    return [not, !list && type === "string" ? select(kinds, row.valueType, (v) => ctx.update({ valueType: v }, true)) : h("span", { class: "hint" }, list ? "list" : type)];
  },
  renderFields(row, ctx, h, select) {
    const type = entraAttrType(row.attr), list = LIST_OPS.has(row.op);
    const ops = operatorsForEntraAttr(row.attr).map((o) => [o.id, o.label]);
    const opSel = select(ops, row.op, (v) => ctx.update({ op: v }, true), "grow");
    if (type === "plans") return h("div", {},
      h("div", { class: "line" }, select([["servicePlanId", "servicePlanId"], ["service", "service"]], row.planBy || "servicePlanId", (v) => ctx.update({ planBy: v })),
        inp({ value: row.value, placeholder: row.planBy === "service" ? "e.g. SCO" : "service plan GUID", oninput: (e) => ctx.update({ value: e.target.value }) })),
      h("div", { class: "line" }, h("span", { class: "hint" }, "capabilityStatus"), inp({ value: row.planStatus || "", placeholder: "e.g. Enabled (optional)", oninput: (e) => ctx.update({ planStatus: e.target.value }) })));
    if (type === "memberOf") return h("div", {}, h("div", { class: "line" }, opSel,
      inp({ value: row.value, placeholder: "group object IDs, comma separated", oninput: (e) => ctx.update({ value: e.target.value }) })));
    if (type === "collection") return h("div", {}, h("div", { class: "line" }, opSel,
      inp({ value: row.value, placeholder: "value (e.g. smtp:alias@ or @contoso.com)", oninput: (e) => ctx.update({ value: e.target.value }) })));
    if (type === "date") return h("div", {}, h("div", { class: "line" }, opSel,
      select([["date", "date"], ["now", "system.now + days"]], row.valueType === "now" ? "now" : "date", (v) => ctx.update({ valueType: v, value: v === "now" ? "0" : "" }, true)),
      inp({ value: row.value, placeholder: row.valueType === "now" ? "days to add (0 = now)" : "yyyy-mm-dd", oninput: (e) => ctx.update({ value: e.target.value }) })));
    const isNull = row.valueType === "null" && !list;
    const valueCtl = row.valueType === "bool" && !list
      ? select(["true", "false"], row.value === "false" ? "false" : "true", (v) => ctx.update({ value: v }), "grow")
      : isNull ? h("span", { class: "hint grow" }, "null — no value (not the text \"null\")")
        : inp({ value: row.value, placeholder: list ? "val1,val2" : (dev && DEVICE_VALUE_HINTS[row.attr]) || "value", oninput: (e) => ctx.update({ value: e.target.value }) });
    return h("div", {}, h("div", { class: "line" }, opSel, valueCtl));
  },
  footer: dev ? "A device rule can only contain device attributes — it can't mix in user attributes, and devices and users can't be in the same group. extensionAttribute1–15 must be written on the device object first. organizationalUnit is no longer supported."
    : "Device rules (device.*) have their own builder. The Direct Reports rule and custom security attributes aren't built here — paste them into the portal's text box. Custom extension properties can be typed into the attribute box as extension_<appId without hyphens>_<name>. onPremisesSamAccountName isn't a supported dynamic-rule property.",
}); };

// ---- tools: one entry per page, grouped into sidebar sections ----
const I = {   // 24x24 outline icons, drawn inline (the extension can't load an icon font)
  book: "M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z M5 17a3 3 0 013-3h11",
  filter: "M4 5h16l-6.5 7.5V19l-3 1.5v-8z", table: "M4 5h16v14H4z M4 11h16 M10 5v14", users: "M9 8a3 3 0 106 0 3 3 0 00-6 0 M5 20a7 7 0 0114 0",
  laptop: "M5 6h14v9H5z M3 19h18", search: "M11 4a7 7 0 100 14 7 7 0 000-14z M20 20l-4-4", stack: "M12 4l8 4-8 4-8-4z M4 12l8 4 8-4 M4 16l8 4 8-4",
  group: "M7 9a2.5 2.5 0 105 0 2.5 2.5 0 00-5 0 M3 19a5.5 5.5 0 0111 0 M15 6.5a2.5 2.5 0 010 5 M17 14a5 5 0 014 5", hash: "M5 9h14 M5 15h14 M10 4L8 20 M16 4l-2 16",
  id: "M4 6h16v12H4z M8 11a1.5 1.5 0 103 0 1.5 1.5 0 00-3 0 M7 15a3 3 0 015 0 M14 10h4 M14 14h3", shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4",
  key: "M5 17a3 3 0 106 0 3 3 0 10-6 0 M10 14l10-10 M17 7l3 3 M14 10l2 2", code: "M9 7l-5 5 5 5 M15 7l5 5-5 5", cal: "M5 6h14v14H5z M5 10h14 M9 3v4 M15 3v4",
  flow: "M4 4h6v6H4z M14 14h6v6h-6z M10 7h4a2 2 0 012 2v5",
  clock: "M12 3a9 9 0 100 18 9 9 0 000-18z M12 7v5l3 2", list: "M9 7h11 M9 12h11 M9 17h11 M4.5 7h.01 M4.5 12h.01 M4.5 17h.01", diff: "M6 8h8 M10 4v8 M6 18h8",
  db: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6 M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6",
  json: "M8 4c-2 0-3 1-3 3v2c0 1-1 2-2 3 1 1 2 2 2 3v2c0 2 1 3 3 3 M16 4c2 0 3 1 3 3v2c0 1 1 2 2 3-1 1-2 2-2 3v2c0 2-1 3-3 3", lock: "M6 11h12v9H6z M8 11V8a4 4 0 018 0v3",
};
const icon = (k) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", I[k]); s.append(p); return s; };
const SECTIONS = [
  ["Saviynt", [
    ["Saviynt rule builder", "filter", "Build Advance Config conditions with AND / OR and groups", saviynt],
    ["SQL query builder", "db", "Build the SQL for Saviynt's Analytics Data Analyzer from users, accounts and endpoints", createAnalyticsView],
    ["User import CSV", "table", "Edit and generate Saviynt user import files, with dates sorted out", createSaviyntCsvView, true],
    ["Account import CSV", "list", "Build the file for Saviynt's Upload Account, with endpoint, status and owners checked", createAccountCsvView]]],
  ["Microsoft", [
    ["Entra user rule builder", "users", "Dynamic membership rules for users", () => entraBuilder("user")],
    ["Entra device rule builder", "laptop", "Dynamic membership rules for devices", () => entraBuilder("device")],
    ["Graph query builder", "search", "Build Microsoft Graph URLs with $filter, $select and more", createGraphQueryView],
    ["Graph batch builder", "stack", "Combine Graph requests into one $batch call", createGraphBatchView, true],
    ["Entra group members CSV", "group", "Build the CSV for Entra's bulk add or remove members", createGroupCsvView]]],
  ["Decoders", [
    ["GUID / ImmutableId", "hash", "Convert between a GUID and an Entra ImmutableId", createGuidView],
    ["SID", "id", "Decode and convert Windows SIDs", createSidView],
    ["userAccountControl", "shield", "Decode and build userAccountControl values", createUacView],
    ["JWT", "key", "Decode a JSON Web Token", createJwtView],
    ["Base64 / URL", "code", "Encode and decode Base64 and URL text", createEncodeView]]],
  ["Time", [
    ["Cron", "cal", "Read and build cron schedules", createCronView],
    ["Time converter", "clock", "Convert a time between time zones", createTimeView]]],
  ["Tools", [
    ["Merge CSV", "stack", "Stack the parts of a Saviynt export into one file, count rows by endpoint and task type, and export the rows behind a count", createMergeCsvView, true],
    ["List editor", "list", "Clean up, edit and combine a list (sort, change case, remove duplicates, find and replace), and format values as a SQL IN list", createListsView],
    ["Workflows", "flow", "Run pasted text through a saved chain of steps, for example a CSV column to a SQL IN list", createWorkflowsView],
    ["Compare", "diff", "Compare two texts line by line to see what changed, or two lists to see what is only in one and what is in both", createDiffView],
    ["JSON", "json", "Format, minify and validate JSON", createJsonView],
    ["Password generator", "lock", "Generate random passwords", createPasswordView]]],
];
const TOOLS = SECTIONS.flatMap(([sec, items]) => items.map(([name, ic, desc, make, wide]) => ({ sec, name, ic, desc, make, wide: !!wide, id: (sec + "-" + name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") })));
// Reference tables isn't a tool, so it has no sidebar row: open it from the Settings menu (or Find a tool).
TOOLS.push({ sec: "Reference", name: "Reference tables", ic: "book", desc: "Your own names and keys, suggested as you type in the tools", make: createReferenceView, wide: false, id: "reference" });
const nav = document.getElementById("tools"), main = document.getElementById("main"), acts = document.getElementById("acts");
const made = {};
SECTIONS.forEach(([sec, items], si) => {
  nav.append(h("div", { class: "sepline" }), h("button", { class: "sec", "data-sec": sec, "aria-expanded": "true", onclick: () => toggleSec(sec) }, h("span", {}, sec), h("span", { class: "scount" })));
  items.forEach(([name]) => { const t = TOOLS.find((x) => x.sec === sec && x.name === name);
    nav.append(h("button", { class: "tool", "data-id": t.id, "data-sec": sec, "data-name": name, title: name, onclick: () => go(t.id) }, icon(t.ic), h("span", {}, name))); });
});
// Sections fold from their headings; the section holding the open tool never folds. Remembered.
let folded = new Set(), curSec = "";
function applyFold() {
  nav.querySelectorAll(".sec").forEach((hd) => {
    const sec = hd.dataset.sec, f = folded.has(sec) && sec !== curSec, n = nav.querySelectorAll('.tool[data-sec="' + sec + '"]').length;
    hd.setAttribute("aria-expanded", String(!f)); hd.classList.toggle("folded", f);
    hd.title = (f ? "Unfold " : "Fold ") + sec + " (" + n + " tools)"; hd.querySelector(".scount").textContent = f ? String(n) : "";
    nav.querySelectorAll('.tool[data-sec="' + sec + '"]').forEach((b) => b.classList.toggle("fold", f));
  });
}
function toggleSec(sec) {
  if (sec === curSec) return;
  folded.has(sec) ? folded.delete(sec) : folded.add(sec);
  try { chrome.storage.local.set({ foldedSections: [...folded] }); } catch {}
  applyFold();
}
chrome.storage.local.get("foldedSections").then((r) => { if (Array.isArray(r.foldedSections)) { folded = new Set(r.foldedSections); applyFold(); } }).catch(() => {});
function show(id) {
  const t = TOOLS.find((x) => x.id === id) || TOOLS[0];
  [...nav.querySelectorAll(".tool")].forEach((b) => b.classList.toggle("on", b.dataset.id === t.id));
  curSec = t.sec; applyFold();
  document.getElementById("tTitle").textContent = t.name; document.getElementById("tDesc").textContent = t.desc; document.getElementById("tDesc").title = t.desc; document.title = t.name + " · IAM Toolkit";
  const v = (made[t.id] ||= t.make());
  main.replaceChildren(h("div", { class: "content" + (t.wide ? " wide" : "") }, v));
  setRail(v.rail); watchGutter();
  acts.replaceChildren(...(v.toolbar ? [v.toolbar] : [])); acts.hidden = !v.toolbar;
  main.scrollTop = 0;
  try { chrome.storage.local.set({ lastTool: t.id }); } catch {}
}
const workspaces = initWorkspaces(document.getElementById("workspaces"), { tools: TOOLS, made, current: () => location.hash.slice(1), ensure: (id) => (made[id] ||= TOOLS.find((t) => t.id === id).make()), open: (id) => { if (id) go(id); } });
setSendHook({ ensure: (id) => (made[id] ||= TOOLS.find((t) => t.id === id).make()), go: (id) => go(id) });
document.getElementById("mWorkspaces").addEventListener("click", () => { closeMenu(); workspaces.open(); });
function go(id) { if (location.hash === "#" + id) show(id); else location.hash = id; }
window.addEventListener("hashchange", () => { const raw = location.hash.slice(1), id = ID_ALIASES[raw] || raw; if (id !== raw) history.replaceState(null, "", "#" + id); show(id); });
// First load: a link wins, then the last tool used (older versions stored a tab name plus a sub-tab).
migrateStorage(chrome.storage.local, TOOLS).catch(() => null).then(() => chrome.storage.local.get(["lastTool", "tourDone"])).then((r) => {
  if (r.tourDone === undefined) { try { chrome.storage.local.set({ tourDone: true }); } catch {} if (r.lastTool === undefined) setTimeout(() => tour.open(), 300); }
  let id = location.hash.slice(1); id = ID_ALIASES[id] || id;
  if (!TOOLS.some((t) => t.id === id)) id = TOOLS.some((t) => t.id === (ID_ALIASES[r.lastTool] || r.lastTool)) ? (ID_ALIASES[r.lastTool] || r.lastTool) : TOOLS[0].id;
  if (location.hash.slice(1) !== id) history.replaceState(null, "", "#" + id);
  show(id);
}).catch(() => show(TOOLS[0].id));

// Keep the gap on the right of the content the same as on the left: the scrollbar strip counts as part of the 20px.
function balanceGutter() {
  // Constant whether or not a scrollbar is showing, so the content never shifts when one appears.
  const g = main.offsetWidth - main.clientWidth, total = document.body.classList.contains("rail-docked") ? 14 : 20;
  main.style.paddingRight = Math.max(4, total - g) + "px";
}
var gutterRO = null;
function watchGutter() { if (!gutterRO) { try { gutterRO = new ResizeObserver(balanceGutter); } catch { return; } } gutterRO.disconnect(); gutterRO.observe(main); if (main.firstElementChild) gutterRO.observe(main.firstElementChild); balanceGutter(); }
watchGutter();
window.addEventListener("resize", balanceGutter); balanceGutter();

// ---- right-hand rail: this tool's saved items and built-in snippets ----
const rail = document.getElementById("rail"), railBtn = document.getElementById("railBtn"), rbody = document.getElementById("rbody");
const rtTitle = document.getElementById("rtTitle");
const railMq = window.matchMedia("(min-width: 1500px)");
let railPref, railData = null, railObs = null, showExamples = true;
const railOpen = () => !!railData && (railPref === undefined ? railMq.matches : railPref);
function applyRail() {
  const open = railOpen();
  railBtn.hidden = !railData; rail.hidden = !open; railBtn.setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("rail-docked", open && railMq.matches);
  document.body.classList.toggle("rail-over", open && !railMq.matches);
  document.body.classList.toggle("rail-tool", !!railData);
  balanceGutter();
}
function drawRail() {
  if (!railData) return;
  const label = railData.label || "Saved items", ex = showExamples ? railData.snippets || [] : [];
  const q = h("input", { class: "rsearch", placeholder: "Search " + label.toLowerCase() + "…", "aria-label": "Search " + label.toLowerCase(), spellcheck: "false" });
  const holder = h("div", {}, ...railData.saved), empty = h("div", { class: "muted rempty" }, "Nothing saved yet. Use Save in the button row.");
  let touched = false;
  const det = ex.length ? h("details", { class: "rex", ontoggle: (e) => { if (e.isTrusted) touched = true; } }, h("summary", {}, "Examples (" + ex.length + ")"),
    h("div", { class: "hint" }, "Ready-made starting points. Load replaces what is on screen (Undo brings it back)."),
    h("div", { class: "hint" }, "Don't need these? Turn them off in ", h("a", { href: "#", onclick: (e) => { e.preventDefault(); openSettings(); } }, "Settings"), "."),
    ...ex.map((s) => h("div", { class: "saved snip" }, h("div", { class: "ihead" }, h("span", { class: "sname" }, s.name),
      h("button", { class: "btn", onclick: () => s.load() }, "Load"),
      h("button", { class: "btn", onclick: (e) => { navigator.clipboard.writeText(s.text); e.target.textContent = "Copied"; setTimeout(() => (e.target.textContent = "Copy"), 900); } }, "Copy"),
      railData.saveCopy ? h("button", { class: "btn", title: "Add a copy to " + label, onclick: (e) => { railData.saveCopy(s.text, s.name); e.target.textContent = "Added"; setTimeout(() => (e.target.textContent = "Add to " + label.toLowerCase()), 900); } }, "Add to " + label.toLowerCase()) : null),
      h("code", {}, s.preview || s.text)))) : null;
  const upd = () => {
    const n = holder.querySelectorAll(".saved:not(.item)").length, t = label;
    rtTitle.textContent = t; railBtn.textContent = t; empty.hidden = n > 0;
    if (det && !touched) det.open = n === 0;
  };
  q.addEventListener("input", () => { const s = q.value.toLowerCase(); holder.querySelectorAll(".saved").forEach((r) => { r.hidden = !!s && !r.textContent.toLowerCase().includes(s); }); });
  railObs && railObs.disconnect(); railObs = new MutationObserver(upd); railObs.observe(holder, { childList: true, subtree: true });
  rbody.replaceChildren(q, empty, holder, ...(det ? [det] : [])); upd();
}
function setRail(r) { railData = r || null; applyRail(); drawRail(); }
const setRailPref = (v) => { railPref = v; try { chrome.storage.local.set({ railOpen: v }); } catch {} applyRail(); };
railBtn.addEventListener("click", () => setRailPref(!railOpen()));
document.getElementById("rtClose").addEventListener("click", () => setRailPref(false));
railMq.addEventListener("change", applyRail);
chrome.storage.local.get(["railOpen", "showExamples"]).then((r) => { if (typeof r.railOpen === "boolean") railPref = r.railOpen; showExamples = r.showExamples !== false; applyRail(); drawRail(); }).catch(() => {});
try { chrome.storage.onChanged.addListener((c) => { if (c.showExamples) { showExamples = c.showExamples.newValue !== false; drawRail(); } }); } catch {}

// ---- sidebar: collapses to icons on a narrow window, or when you choose ----
const sbToggle = document.getElementById("sbToggle"), mq = window.matchMedia("(max-width: 900px)");
let sbPref;
function applySidebar() {
  const collapsed = sbPref === undefined ? mq.matches : sbPref;
  document.body.classList.toggle("sb-collapsed", collapsed);
  const label = collapsed ? "Expand the sidebar" : "Collapse the sidebar"; sbToggle.title = label; sbToggle.setAttribute("aria-label", label);
}
sbToggle.addEventListener("click", () => { sbPref = !document.body.classList.contains("sb-collapsed"); try { chrome.storage.local.set({ sidebarCollapsed: sbPref }); } catch {} applySidebar(); });
mq.addEventListener("change", applySidebar);
chrome.storage.local.get("sidebarCollapsed").then((r) => { if (typeof r.sidebarCollapsed === "boolean") sbPref = r.sidebarCollapsed; applySidebar(); }).catch(applySidebar);
document.getElementById("sver").textContent = chrome.runtime.getManifest().version_name || chrome.runtime.getManifest().version;

// ---- Ctrl+K: type to find a tool ----
{ const mac = /Mac|iPhone|iPad/i.test(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent);
  const kbd = document.querySelector("#jumpBtn kbd"), btn = document.getElementById("jumpBtn");
  if (kbd) kbd.textContent = mac ? "⌘ K" : "Ctrl K"; if (btn) btn.title = "Find a tool (" + (mac ? "⌘K" : "Ctrl+K") + ")"; }
const jump = document.getElementById("jump"), jumpIn = document.getElementById("jumpIn"), jumpList = document.getElementById("jumpList");
let jumpSel = 0, jumpItems = [];
// Command palette (Ctrl K): tools, actions, and your saved workspaces, workflows and SQL queries.
let paletteExtra = [];
const theme = () => { const r = document.documentElement, cur = r.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"), n = cur === "dark" ? "light" : "dark"; localStorage.setItem("theme", n); r.setAttribute("data-theme", n); };
const ACTIONS = [
  ["Open Settings", "Appearance, save and backup, sync folder", () => openSettings()],
  ["Save a workspace", "Keep what is typed into the tools you have opened", () => workspaces.open()],
  ["Switch between light and dark", "Theme", theme],
  ["Reference tables", "Endpoints, employee types and your own tables", () => go("reference")],
  ["User guide", "Opens in a new tab", () => chrome.tabs.create({ url: chrome.runtime.getURL("guide.html") })],
  ["What's new", "Opens in a new tab", () => chrome.tabs.create({ url: chrome.runtime.getURL("whatsnew.html") })],
  ["Take the tour", "A short first-run walkthrough", () => tour.open()],
  ["Keyboard shortcuts", "", () => shortcuts.open()],
];
async function loadExtra() {
  const out = [];
  try { for (const n of await workspaces.names()) out.push({ kind: "Workspace", label: n, sub: "Open this workspace", run: () => workspaces.openNamed(n) }); } catch {}
  try {
    const cur = (await chrome.storage.local.get("workflows")).workflows;
    for (const w of cleanWorkflows(cur === undefined ? STARTER_WORKFLOWS : cur)) out.push({ kind: "Workflow", label: w.name, sub: w.description || "Open in Workflows", run: () => { const v = made["tools-workflows"] ||= TOOLS.find((t) => t.id === "tools-workflows").make(); go("tools-workflows"); const sel = v.querySelector("select[aria-label='Saved workflow']"); if (sel) { sel.value = w.name; sel.dispatchEvent(new Event("change", { bubbles: true })); } } });
  } catch {}
  try {
    const sid = "saviynt-sql-query-builder";
    for (const q of ((await chrome.storage.local.get("savedRules")).savedRules || []).filter((x) => x.kind === "analytics" && x.text))
      out.push({ kind: "SQL query", label: q.name || "Unnamed query", sub: q.text.replace(/\s+/g, " ").slice(0, 90), run: () => { const v = made[sid] ||= TOOLS.find((t) => t.id === sid).make(); go(sid); v.loadText && v.loadText(q.text); } });
  } catch {}
  paletteExtra = out;
}
const paletteItems = () => [...TOOLS.map((t) => ({ kind: t.sec, label: t.name, sub: t.desc, id: t.id, run: () => go(t.id) })), ...ACTIONS.map(([label, sub, run]) => ({ kind: "Action", label, sub, run })), ...paletteExtra];
function drawJump() {
  const words = jumpIn.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  jumpItems = paletteItems().filter((it) => { const hay = (it.label + " " + it.kind + " " + it.sub).toLowerCase(); return words.every((w) => hay.includes(w)); });
  // With nothing typed, the tools you used last come first.
  if (!words.length) { const rec = recentTools(); const rank = (it) => { const k = it.id ? rec.indexOf(it.id) : -1; return k < 0 ? 99 : k; }; jumpItems = jumpItems.map((it, i) => [it, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((x) => x[0]).map((it) => (rank(it) < 99 ? { ...it, kind: "Recent" } : it)); }
  jumpSel = Math.min(jumpSel, Math.max(0, jumpItems.length - 1));
  jumpList.replaceChildren(...(jumpItems.length ? jumpItems.map((t, i) => h("li", { role: "option", class: i === jumpSel ? "on" : "", onclick: () => pick(t), onmousemove: () => { jumpSel = i; [...jumpList.children].forEach((x, k) => x.classList.toggle("on", k === i)); } },
    h("span", { class: "jsec" }, t.kind), h("span", {}, t.label), h("span", { class: "jdesc" }, t.sub))) : [h("li", { class: "jdesc" }, "Nothing matches")]));
}
const recentTools = () => { try { return JSON.parse(localStorage.getItem("recentTools") || "[]").slice(0, 5); } catch { return []; } };
function pick(t) { jump.close(); if (t.id) { try { localStorage.setItem("recentTools", JSON.stringify([t.id, ...recentTools().filter((x) => x !== t.id)].slice(0, 5))); } catch {} } t.run(); }
function openJump() { jumpIn.value = ""; jumpSel = 0; drawJump(); if (!jump.open) jump.showModal(); jumpIn.focus(); loadExtra().then(() => { if (jump.open) drawJump(); }); }
jumpIn.addEventListener("input", () => { jumpSel = 0; drawJump(); });
jumpIn.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); jumpSel = (jumpSel + (e.key === "ArrowDown" ? 1 : -1) + jumpItems.length) % Math.max(1, jumpItems.length); drawJump(); jumpList.children[jumpSel]?.scrollIntoView({ block: "nearest" }); }
  else if (e.key === "Enter" && jumpItems[jumpSel]) { e.preventDefault(); pick(jumpItems[jumpSel]); }
});
jump.addEventListener("click", (e) => { if (e.target === jump) jump.close(); });
document.getElementById("jumpBtn").addEventListener("click", openJump);
document.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") { e.preventDefault(); jump.open ? jump.close() : openJump(); } });

installA11y();
startSyncFolder();
const shortcuts = installShortcuts({ tools: TOOLS, current: () => nav.querySelector(".tool.on")?.dataset.id, go, openJump });
const tour = initTour(document.getElementById("tour"), { done: () => { try { chrome.storage.local.set({ tourDone: true }); } catch {} } });
document.getElementById("mTour").addEventListener("click", () => { closeMenu(); tour.open(); });
document.getElementById("mKeys").addEventListener("click", () => { closeMenu(); shortcuts.open(); });
