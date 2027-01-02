// Settings form, shared by the pop-up in panel.html and the extension options page.
// Styled like Runbook Recorder's Settings: section headings, full-width selects, Cancel / Save.
// Saved item types as Settings lists them: groups of [kinds, label, tool to open]. Each group opens out to its types.
const SAVED_GROUPS = [
  ["Saviynt", [[["saviynt"], "Saviynt rules", "saviynt-saviynt-rule-builder"], [["saviynt-csv"], "Saviynt CSV sets and templates", "saviynt-user-import-csv"], [["account-csv"], "Account import column sets", "saviynt-account-import-csv"], [["analytics"], "Analytics queries", "saviynt-analytics-builder"], [["fill-item"], "Snippets", null]]],
  ["Microsoft", [[["entra"], "Entra user rules", "microsoft-entra-user-rule-builder"], [["entra-device"], "Entra device rules", "microsoft-entra-device-rule-builder"], [["graph-query"], "MS Graph queries", "microsoft-graph-query-builder"], [["graph-batch"], "MS Graph batches", "microsoft-graph-batch-builder"]]],
  ["Reference tables", [[["ref-endpoint"], "Endpoints", "reference"], [["ref-employeetype"], "Employee types", "reference"], [["ref-customprop"], "Custom properties", "reference"], [["ref-extattr"], "Extension attributes", "reference"], [["ref-ctable", "ref-crow"], "Your own tables and their values", "reference"]]],
];
import { openPicker } from "./colorpicker.js";
import * as sync from "./syncfolder.js";
import { STARTER_PRESETS as STARTERS } from "./lib/findreplace.js";
import { STARTER_WORKFLOWS } from "./lib/workflows.js";
import { DEFAULT_QUICK } from "./lib/extras.js";
import { cleanWorkspaces, mergeWorkspaces } from "./lib/workspaces.js";
import { buildBackup, parseBackup, mergeSaved, mergePairs, cleanPairs, cleanName, MAX_PAIRS, cleanCombos, mergeCombos, cleanFindPresets, mergeFindPresets, cleanWorkflows, mergeWorkflows, cleanQuickAdds, mergeQuickAdds, cleanPins, mergePins } from "./lib/backup.js";
const load = async () => (await chrome.storage.local.get("savedRules")).savedRules || [];

const TEMPLATE = `
  <div class="segmented tabsw" role="tablist" aria-label="Settings sections"><button type="button" role="tab" class="on" aria-selected="true" data-tab="general">General</button><button type="button" role="tab" aria-selected="false" data-tab="save">Save &amp; backup</button></div>
  <div data-pane="general" role="tabpanel">
  <section class="grp">
    <h3>Appearance</h3>
    <div class="srow2"><div class="st"><b>Theme</b><span class="sub">Follow the system, or pick light or dark.</span></div>
      <select id="setTheme" aria-label="Theme"><option value="system">System (default)</option><option value="light">Light</option><option value="dark">Dark</option></select></div>
    <div class="srow2"><div class="st"><b>Density</b><span class="sub">Compact fits more on screen: smaller buttons, fields and text.</span></div>
      <select id="setDensity" aria-label="Density"><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></div>
    <div class="srow2 accrow"><div class="st"><b>Accent colour</b><span class="sub">Buttons, highlights, the logo and the toolbar icon.</span></div>
      <div class="swatches" data-swatches role="radiogroup" aria-label="Accent colour"></div></div>
    <details id="accPanel" class="accpanel">
      <summary><span class="pairchip" id="accChip" aria-hidden="true"></span><span id="accSum">Section colour</span></summary>
      <div class="accbody">
        <p class="hint">The primary colour is for buttons, selection, the logo and the toolbar icon. The section colour is for the section headings in the sidebar.</p>
        <div class="accfields">
          <label class="accfield"><span class="lab">Primary</span><span class="row"><button type="button" class="accsw" id="accPriC" aria-label="Primary colour, open the colour picker" title="Open the colour picker"></button><input type="text" id="accPriT" maxlength="7" spellcheck="false" aria-label="Primary colour hex"></span></label>
          <label class="accfield"><span class="lab">Section colour</span><span class="row"><button type="button" class="accsw" id="accSecC" aria-label="Section colour, open the colour picker" title="Open the colour picker"></button><input type="text" id="accSecT" maxlength="7" spellcheck="false" aria-label="Section colour hex"></span></label>
        </div>
        <div class="accprev" aria-hidden="true">
          <div class="mini"><div class="h1">Saviynt</div><div class="t on">SQL query builder</div><div class="t">Rule builder</div><div class="h1">Microsoft</div><div class="t">Graph query builder</div></div>
          <div class="side"><span class="pbtn">Save</span></div>
        </div>
        <div class="accname">
          <input type="text" id="accName" maxlength="24" placeholder="Name this pair to save it" aria-label="Name for this colour pair">
          <button type="button" class="btn" id="accSave">Save as new</button>
          <button type="button" class="btn danger" id="accDel" hidden>Delete</button>
        </div>
        <div class="accact"><button type="button" class="btn" id="accReset">Reset section colour</button><span class="hint" id="accNote"></span></div>
      </div>
    </details>
  </section>
  <section class="grp">
    <h3>Saved items panel</h3>
    <div class="srow2"><div class="st"><b>Show examples in the Saved items panel</b><span class="sub">Example rules and snippets beside each builder.</span></div>
      <input type="checkbox" id="setExamples" checked hidden>
      <div class="seg" role="radiogroup" aria-label="Show examples in the Saved items panel" data-seg="setExamples"><button type="button" role="radio" data-v="1">On</button><button type="button" role="radio" data-v="0">Off</button></div></div>
  </section>
  </div>
  <div data-pane="save" role="tabpanel" hidden>
    <p class="sub panenote">Changes on this tab apply straight away.</p>
  <section class="grp" id="syncGrp" hidden>
    <h3>Sync folder</h3>
    <p class="sub">Keep your saved items and settings in a folder you choose, such as OneDrive or a network drive. A reinstall or another computer picks them up from there. The toolkit keeps a folder called <code>iam-toolkit-sync</code> inside it with one small file for each saved item, so two computers changing different items never overwrite each other. Use Export backup for a single backup file.</p>
    <div class="line"><button type="button" class="btn" id="syncConnect">Choose folder…</button><button type="button" class="btn" id="syncNow" hidden>Sync now</button><button type="button" class="btn danger" id="syncOff" hidden>Disconnect</button>
      </div>
    <div class="srow2" id="syncAutoL" hidden><div class="st"><b>Sync automatically</b><span class="sub">When the toolkit opens, and a few seconds after something changes. Takes effect straight away, no need to press Save.</span></div>
      <div class="seg" role="radiogroup" aria-label="Sync automatically" data-syncauto><button type="button" role="radio" data-v="1">On</button><button type="button" role="radio" data-v="0">Off</button></div></div>
    <p class="sub syncmsg" id="syncMsg" aria-live="polite"></p>
    <p class="sub" id="syncNote" hidden>The browser only tells the toolkit the folder's name, never its full path. To find it, look for the <code>iam-toolkit-sync</code> folder in OneDrive or the network drive you chose.</p>
  </section>
  <section class="grp">
    <h3>Backup</h3>
    <div class="line"><button type="button" class="btn" data-export>Export backup…</button><button type="button" class="btn" data-import>Import backup…</button><input type="file" accept="application/json,.json" data-file hidden></div>
    <p class="sub" data-bkmsg>Backup covers saved items, workspaces, Merge CSV setups, find and replace presets, workflows, User import CSV quick adds, pinned time zones, the Show examples and Fine-tune brackets settings, Reference tables dropdown orders, the theme, the accent and section colours and your saved colour pairs. Density is not included. Saved items live only in this browser profile unless you use the sync folder.</p>
  </section>
  <section class="grp">
    <h3>Saved items <span class="n" data-saved-total>0</span></h3>
    <div data-saved-list></div>
    <div class="clearall"><span class="sub">Clear all removes every saved item.</span><button type="button" class="btn danger" data-clear>Clear all</button></div>
  </section>
  </div>
  <div class="actions"><button type="button" class="btn" data-cancel>Cancel</button><button type="button" class="btn pri" data-save>Save</button></div>`;

// Small saved things that go in a backup: quick adds, pinned time zones and two on/off preferences. Only what has been set is included.
async function extraSettings() {
  const s = await chrome.storage.local.get(["csvQuickAdds", "timeZoneSettings", "showExamples", "workspaces"]), ls = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  return { workspaces: cleanWorkspaces(s.workspaces), csvQuickAdds: s.csvQuickAdds === undefined ? null : s.csvQuickAdds, tzPins: cleanPins(s.timeZoneSettings && s.timeZoneSettings.pins), showExamples: typeof s.showExamples === "boolean" ? s.showExamples : null, bracketSteppers: ls("bracketSteppers") === "1" ? true : ls("bracketSteppers") === "0" ? false : null };
}

export async function renderSettings(root, { onDone } = {}) {
  root.classList.add("sform");
  root.replaceChildren(...new DOMParser().parseFromString(TEMPLATE, "text/html").body.childNodes); // static markup, no user data
  const $ = (s) => root.querySelector(s);
  // On/Off segmented switches drive a hidden checkbox, so the rest of the form reads one value as before.
  const paintSegs = () => root.querySelectorAll("[data-seg]").forEach((g) => { const on = $("#" + g.dataset.seg).checked; g.querySelectorAll("button").forEach((b) => { const sel = (b.dataset.v === "1") === on; b.classList.toggle("on", sel); b.setAttribute("aria-checked", String(sel)); }); });
  const tabs = root.querySelectorAll("[data-tab]");
  const showTab = (name) => { tabs.forEach((b) => { const on = b.dataset.tab === name; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; }); root.querySelectorAll("[data-pane]").forEach((p) => { p.hidden = p.dataset.pane !== name; }); const sv = root.querySelector("[data-save]"), cn = root.querySelector("[data-cancel]"); if (sv) sv.hidden = name === "save"; if (cn) cn.textContent = name === "save" ? "Close" : "Cancel"; };
  tabs.forEach((b, i) => { b.addEventListener("click", () => showTab(b.dataset.tab)); b.addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]; showTab(n.dataset.tab); n.focus(); e.preventDefault(); } }); });
  showTab("general");
  root.querySelectorAll("[data-seg] button").forEach((b) => b.addEventListener("click", () => { $("#" + b.closest("[data-seg]").dataset.seg).checked = b.dataset.v === "1"; paintSegs(); }));
  paintSegs();

  const openGroups = new Set(); // which groups are expanded; kept across redraws
  const mkClear = (label, kinds, n) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.textContent = "Clear"; b.setAttribute("aria-label", `Clear ${label}`); b.disabled = n === 0;
    b.addEventListener("click", async () => {
      if (!confirm(`Delete the ${n} saved ${n === 1 ? "item" : "items"} in "${label}"? This can't be undone.`)) return;
      await chrome.storage.local.set({ savedRules: (await load()).filter((x) => !kinds.includes(x.kind)) }); refreshSaved();
    });
    return b;
  };
  async function refreshSaved() {
    const all = await load(), box = $("[data-saved-list]"), kids = [];
    for (const [title, rows] of SAVED_GROUPS) {
      const types = rows.map(([kinds, label, tool]) => ({ kinds, label, tool, n: all.filter((x) => kinds.includes(x.kind)).length })), allKinds = types.flatMap((r) => r.kinds), total = types.reduce((a, r) => a + r.n, 0), isOpen = openGroups.has(title);
      const g = document.createElement("div"); g.className = "srow2 sgrp";
      const tg = document.createElement("button"); tg.type = "button"; tg.className = "sgt"; tg.setAttribute("aria-expanded", String(isOpen));
      const ch = document.createElement("span"); ch.className = "chev"; ch.setAttribute("aria-hidden", "true"); ch.textContent = isOpen ? "▾" : "▸";
      const tl = document.createElement("span"); tl.className = "sgl"; tl.textContent = title;
      tg.append(ch, tl); tg.addEventListener("click", () => { isOpen ? openGroups.delete(title) : openGroups.add(title); refreshSaved(); });
      const c = document.createElement("span"); c.className = "n"; c.textContent = String(total);
      g.append(tg, c, mkClear(title, allKinds, total)); kids.push(g);
      if (!isOpen) continue;
      const sub = document.createElement("div"); sub.className = "ssub";
      for (const r of types) {
        const row = document.createElement("div"); row.className = "srow2 stype";
        const t = document.createElement("span"); t.textContent = r.label;
        const cn = document.createElement("span"); cn.className = "n"; cn.textContent = String(r.n);
        row.append(t, cn);
        if (onDone && r.tool) { const o = document.createElement("button"); o.type = "button"; o.className = "linkbtn"; o.textContent = "Open"; o.setAttribute("aria-label", `Open ${r.label}`); o.addEventListener("click", () => { onDone(false); location.hash = r.tool; }); row.append(o); }
        else if (onDone) { const gs = document.createElement("span"); gs.className = "oslot"; gs.textContent = "Open"; gs.setAttribute("aria-hidden", "true"); row.append(gs); }
        row.append(mkClear(r.label, r.kinds, r.n)); sub.append(row);
      }
      kids.push(sub);
    }
    box.replaceChildren(...kids);
    $("[data-saved-total]").textContent = String(all.length);
    $("[data-clear]").disabled = all.length === 0;
  }

  $("#setTheme").value = localStorage.getItem("theme") || "system";
  $("#setDensity").value = localStorage.getItem("density") === "compact" ? "compact" : "comfortable";
  const revertDensity = () => { if (localStorage.getItem("density") === "compact") document.documentElement.setAttribute("data-density", "compact"); else document.documentElement.removeAttribute("data-density"); };
  $("#setDensity").addEventListener("change", () => { const c = $("#setDensity").value === "compact"; if (c) document.documentElement.setAttribute("data-density", "compact"); else document.documentElement.removeAttribute("data-density"); });
  // Accent colour: pick a preset pair or your own colours. It previews at once; Save keeps it and Cancel puts the saved one back.
  // The section colour is used only for section headings; secPick null means the pairing that goes with the primary.
  const T = window.IAMTheme;
  let accentSaved = T ? T.stored() : null, secSaved = T ? T.stored2() : null, accentPick = accentSaved, secPick = secSaved;
  let savedPairs = [], selPair = -1, pairsLoaded = false; // named pairs (up to 8); selPair is the one in use
  const PAIR_NAMES = { Cyan: "violet", Blue: "pink", Violet: "teal", Pink: "teal", Red: "indigo", Orange: "blue", Green: "violet" };
  const same = (a, b) => (a || "") === (b || "");
  const pairIndex = () => savedPairs.findIndex((q) => same(q.p, accentPick) && same(q.s, secPick));
  const nameTaken = (v, except = -1) => savedPairs.some((q, i) => i !== except && q.name.toLowerCase() === v.toLowerCase());
  function applyAccentNow(redraw = true) {
    if (selPair >= 0 && savedPairs[selPair]) Object.assign(savedPairs[selPair], { p: accentPick, s: secPick }); // edits update the pair in use
    T.applyAccent(accentPick, secPick); if (redraw) drawSwatches(); syncAccPanel();
  }
  function syncAccPanel() {
    if (!T || !$("#accPanel")) return;
    const sec = secPick || T.pairFor(accentPick), pri = accentPick || "#00d5ff";
    const set = (id, v) => { const el = $(id); if (el.tagName === "BUTTON") { el.style.background = v; return; } if (el !== document.activeElement) el.value = v; el.classList.remove("bad"); };
    set("#accPriC", pri); set("#accPriT", pri); set("#accSecC", sec); set("#accSecT", sec);
    const chip = $("#accChip"); chip.style.setProperty("--pc1", pri); chip.style.setProperty("--pc2", sec);
    const preset = T.PRESETS.find((x) => same(x[1], accentPick));
    $("#accSum").textContent = secPick ? `Section colour: ${secPick}` : `Section colour: ${preset ? PAIR_NAMES[preset[0]] : sec} (automatic)`;
    $("#accReset").disabled = !secPick;
    const nm = $("#accName"), sel = selPair >= 0 ? savedPairs[selPair] : null, full = savedPairs.length >= MAX_PAIRS;
    if (nm !== document.activeElement) nm.value = sel ? sel.name : (nm.value || "");
    $("#accSave").hidden = !!sel; $("#accDel").hidden = !sel;
    $("#accSave").disabled = !!sel || !cleanName(nm.value) || full || nameTaken(cleanName(nm.value));
    $("#accNote").textContent = sel ? "Saved. Changes you make here update it." : full ? `You can save up to ${MAX_PAIRS} pairs. Delete one to add another.` : secPick ? "Your own section colour." : "Goes with the primary colour.";
  }
  function drawSwatches() {
    const box = $("[data-swatches]"); if (!T || !box) return;
    const isPreset = T.PRESETS.some((p) => same(p[1], accentPick));
    const pick = (hex) => { selPair = -1; accentPick = hex; secPick = null; applyAccentNow(); };
    const swatch = (title, label, on, p, s, onclick) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "sw" + (on ? " on" : ""); b.title = title;
      b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(on)); b.setAttribute("aria-label", label);
      b.style.setProperty("--sw", p || "#00d5ff"); b.style.setProperty("--sw2", s || T.pairFor(p)); b.addEventListener("click", onclick); return b;
    };
    const mk = ([name, hex]) => swatch(`${name}, with ${PAIR_NAMES[name]} section headings`, `${name}, with ${PAIR_NAMES[name]} section headings`, same(hex, accentPick) && selPair < 0, hex, null, () => pick(hex));
    const mkSaved = (q, i) => swatch(q.name, `${q.name}, saved colour pair`, i === selPair, q.p, q.s, () => { selPair = i; accentPick = q.p; secPick = q.s; applyAccentNow(); $("#accPanel").open = true; });
    const custom = document.createElement("label"); custom.className = "sw custom" + (selPair < 0 && !isPreset && accentPick ? " on" : ""); custom.title = "Custom colour"; if (!isPreset && accentPick) custom.style.setProperty("--sw", accentPick);
    const ci = document.createElement("input"); ci.type = "color"; ci.value = accentPick || "#00d5ff"; ci.setAttribute("aria-label", "Custom accent colour");
    ci.addEventListener("input", () => { // no redraw here, so the colour picker stays open
      selPair = -1; accentPick = T.cleanAccent(ci.value); applyAccentNow(false);
      custom.style.setProperty("--sw", accentPick); custom.classList.add("on");
      box.querySelectorAll(".sw:not(.custom)").forEach((x) => { x.classList.remove("on"); x.setAttribute("aria-checked", "false"); });
    });
    custom.append(ci);
    const add = document.createElement("button"); add.type = "button"; add.className = "sw add"; add.textContent = "+"; add.disabled = savedPairs.length >= MAX_PAIRS;
    add.title = add.disabled ? `You can save up to ${MAX_PAIRS} pairs` : "Save this colour pair with a name"; add.setAttribute("aria-label", "Save this colour pair with a name");
    add.addEventListener("click", () => { selPair = -1; $("#accPanel").open = true; $("#accName").value = ""; drawSwatches(); syncAccPanel(); $("#accName").focus(); });
    box.replaceChildren(...T.PRESETS.map(mk), ...savedPairs.map(mkSaved), custom, add);
  }
  // The primary / section colour panel: colour boxes and hex fields both work; a bad hex is flagged and ignored.
  function wireAccPanel() {
    if (!T || !$("#accPanel")) return;
    const bind = (colorId, textId, apply) => {
      $(colorId).addEventListener("click", () => openPicker($(colorId), $(textId).value, { change: (hex) => { const v = T.cleanAccent(hex); if (v) apply(v); } }));
      $(textId).addEventListener("input", () => {
        const raw = $(textId).value, v = T.cleanAccent(raw.startsWith("#") ? raw : "#" + raw);
        if (raw.length < 4) { $(textId).classList.remove("bad"); return; }
        if (!v) { $(textId).classList.add("bad"); return; }
        apply(v);
      });
      $(textId).addEventListener("blur", syncAccPanel);
    };
    bind("#accPriC", "#accPriT", (v) => { accentPick = v; applyAccentNow(); }); // a section colour you chose is kept when the primary changes
    bind("#accSecC", "#accSecT", (v) => { secPick = v; applyAccentNow(); });
    $("#accReset").addEventListener("click", () => { secPick = null; applyAccentNow(); });
    $("#accName").addEventListener("input", () => {
      const v = cleanName($("#accName").value);
      if (selPair >= 0 && savedPairs[selPair]) { // renaming the pair in use
        const clash = nameTaken(v, selPair);
        if (v && !clash) { savedPairs[selPair].name = v; drawSwatches(); }
        $("#accName").classList.toggle("bad", !v || clash);
      } else { $("#accName").classList.toggle("bad", !!v && nameTaken(v)); syncAccPanel(); }
    });
    $("#accName").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("#accSave").click(); } });
    $("#accSave").addEventListener("click", () => {
      const v = cleanName($("#accName").value);
      if (!v || savedPairs.length >= MAX_PAIRS || nameTaken(v)) return;
      savedPairs.push({ name: v, p: accentPick, s: secPick }); selPair = savedPairs.length - 1; drawSwatches(); syncAccPanel();
    });
    $("#accDel").addEventListener("click", () => { // deleting the pair in use goes back to the default cyan
      if (selPair < 0) return;
      savedPairs.splice(selPair, 1); selPair = -1; accentPick = null; secPick = null; $("#accName").value = ""; applyAccentNow();
    });
  }
  wireAccPanel(); drawSwatches(); syncAccPanel();
  chrome.storage.local.get("accentPairs").then((r) => { savedPairs = cleanPairs(r.accentPairs); pairsLoaded = true; selPair = pairIndex(); drawSwatches(); syncAccPanel(); }).catch(() => {});
  chrome.storage.local.get("showExamples").then((r) => { $("#setExamples").checked = r.showExamples !== false; paintSegs(); }).catch(() => {});

  $("[data-clear]").addEventListener("click", async () => {
    if (!confirm("Delete ALL saved items?")) return;
    await chrome.storage.local.set({ savedRules: [] }); await chrome.storage.local.remove("drafts"); refreshSaved();
  });
  const msg = (t) => { $("[data-bkmsg]").textContent = t; };
  $("[data-export]").addEventListener("click", async () => {
    const text = buildBackup({ savedRules: await load(), theme: localStorage.getItem("theme"), accent: T ? T.stored() : null, accent2: T ? T.stored2() : null, accentPairs: cleanPairs((await chrome.storage.local.get("accentPairs")).accentPairs), mergeCombos: cleanCombos((await chrome.storage.local.get("mergeCombos")).mergeCombos), findPresets: cleanFindPresets((await chrome.storage.local.get("findPresets")).findPresets), workflows: cleanWorkflows((await chrome.storage.local.get("workflows")).workflows), ...(await extraSettings()), refOrder: (await chrome.storage.local.get("refOrder")).refOrder || null }, chrome.runtime.getManifest().version);
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = `iam-toolkit-backup-${new Date().toISOString().slice(0, 10)}.json`; document.body.append(a); a.click(); a.remove(); msg("Backup downloaded.");
  });
  $("[data-import]").addEventListener("click", () => $("[data-file]").click());
  $("[data-file]").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    const r = parseBackup(await f.text());
    if (!r.ok) { msg(r.error); return; }
    const m = mergeSaved(await load(), r.savedRules);
    await chrome.storage.local.set({ savedRules: m.list });
    if (r.settings.refOrder) { try { const cur = (await chrome.storage.local.get("refOrder")).refOrder || {}; await chrome.storage.local.set({ refOrder: { ...cur, ...r.settings.refOrder } }); } catch {} }
    if (r.settings.theme) { localStorage.setItem("theme", r.settings.theme); document.documentElement.setAttribute("data-theme", r.settings.theme); $("#setTheme").value = r.settings.theme; }
    let pairsAdded = 0;
    if (T && (r.settings.accent || r.settings.accent2)) { accentSaved = accentPick = r.settings.accent || null; secSaved = secPick = r.settings.accent2 || null; T.setAccent(accentSaved, secSaved); }
    if (T && r.settings.accentPairs) { const mp = mergePairs(savedPairs, r.settings.accentPairs); savedPairs = mp.list; pairsAdded = mp.added; pairsLoaded = true; await chrome.storage.local.set({ accentPairs: savedPairs }); }
    let combosAdded = 0;
    if (r.settings.mergeCombos) { try { const mc = mergeCombos((await chrome.storage.local.get("mergeCombos")).mergeCombos, r.settings.mergeCombos); combosAdded = mc.added; await chrome.storage.local.set({ mergeCombos: mc.list }); } catch {} }
    let fpAdded = 0;
    if (r.settings.findPresets) { try { const cur = (await chrome.storage.local.get("findPresets")).findPresets; const mp = mergeFindPresets(cur === undefined ? STARTERS : cur, r.settings.findPresets); fpAdded = mp.added; await chrome.storage.local.set({ findPresets: mp.list }); } catch {} }
    let qaAdded = 0;
    if (r.settings.csvQuickAdds) { try { const cur = (await chrome.storage.local.get("csvQuickAdds")).csvQuickAdds; const mq = mergeQuickAdds(cur === undefined ? DEFAULT_QUICK : cur, r.settings.csvQuickAdds); qaAdded = mq.added; await chrome.storage.local.set({ csvQuickAdds: mq.list }); } catch {} }
    if (r.settings.tzPins) { try { const cur = (await chrome.storage.local.get("timeZoneSettings")).timeZoneSettings || {}; await chrome.storage.local.set({ timeZoneSettings: { ...cur, pins: mergePins(cur.pins, r.settings.tzPins).list } }); } catch {} }
    if (typeof r.settings.showExamples === "boolean") { try { await chrome.storage.local.set({ showExamples: r.settings.showExamples }); $("#setExamples").checked = r.settings.showExamples; paintSegs(); } catch {} }
    if (typeof r.settings.bracketSteppers === "boolean") { try { localStorage.setItem("bracketSteppers", r.settings.bracketSteppers ? "1" : "0"); } catch {} }
    let wfAdded = 0;
    if (r.settings.workflows) { try { const cur = (await chrome.storage.local.get("workflows")).workflows; const mw = mergeWorkflows(cur === undefined ? STARTER_WORKFLOWS : cur, r.settings.workflows); wfAdded = mw.added; await chrome.storage.local.set({ workflows: mw.list }); } catch {} }
    let wsAdded = 0;
    if (r.settings.workspaces) { try { const mw = mergeWorkspaces((await chrome.storage.local.get("workspaces")).workspaces, r.settings.workspaces); wsAdded = mw.added; await chrome.storage.local.set({ workspaces: mw.list }); } catch {} }
    if (T) { selPair = pairIndex(); drawSwatches(); syncAccPanel(); }
    msg(`Imported ${m.added} saved item${m.added === 1 ? "" : "s"}` + (m.duplicates ? `, ${m.duplicates} already there` : "") + (pairsAdded ? `, ${pairsAdded} colour pair${pairsAdded === 1 ? "" : "s"}` : "") + (combosAdded ? `, ${combosAdded} Merge CSV setup${combosAdded === 1 ? "" : "s"}` : "") + (fpAdded ? `, ${fpAdded} find and replace preset${fpAdded === 1 ? "" : "s"}` : "") + (wfAdded ? `, ${wfAdded} workflow${wfAdded === 1 ? "" : "s"}` : "") + (wsAdded ? `, ${wsAdded} workspace${wsAdded === 1 ? "" : "s"}` : "") + (qaAdded ? `, ${qaAdded} quick add${qaAdded === 1 ? "" : "s"}` : "") + (r.skipped ? `, ${r.skipped} skipped (not recognised)` : "") + ".");
    refreshSaved();
  });
  // Theme previews at once like density and accent; Cancel puts the saved one back.
  const applyTheme = (t) => { if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t); else document.documentElement.removeAttribute("data-theme"); };
  $("#setTheme").addEventListener("change", () => applyTheme($("#setTheme").value));
  $("[data-cancel]").addEventListener("click", () => { applyTheme(localStorage.getItem("theme") || "system"); revertDensity(); if (T && !(same(accentPick, accentSaved) && same(secPick, secSaved))) T.applyAccent(accentSaved, secSaved); return onDone ? onDone(false) : renderSettings(root); });
  $("[data-save]").addEventListener("click", async () => {
    const theme = $("#setTheme").value;
    try { if ($("#setDensity").value === "compact") localStorage.setItem("density", "compact"); else localStorage.removeItem("density"); } catch {}
    if (T) { T.setAccent(accentPick, secPick); accentSaved = accentPick; secSaved = secPick; }
    if (T && pairsLoaded) { try { await chrome.storage.local.set({ accentPairs: savedPairs }); } catch {} }
    try { await chrome.storage.local.set({ showExamples: $("#setExamples").checked }); } catch {}
    if (theme === "system") { localStorage.removeItem("theme"); document.documentElement.removeAttribute("data-theme"); }
    else { localStorage.setItem("theme", theme); document.documentElement.setAttribute("data-theme", theme); }
    sync.nudge();
    if (onDone) onDone(true);
    else { await renderSettings(root); const n = document.createElement("p"); n.className = "sub"; n.textContent = "Saved."; root.querySelector(".actions").before(n); }
  });
  // Sync folder
  (async () => {
    if (!sync.supported()) return;
    const g = $("#syncGrp"), say = (t) => { $("#syncMsg").textContent = t; };
    g.hidden = false;
    const draw = async () => {
      const i = await sync.info();
      $("#syncConnect").textContent = i.connected ? "Change folder…" : "Choose folder…";
      for (const id of ["#syncNow", "#syncOff", "#syncAutoL"]) $(id).hidden = !i.connected;
      $("[data-syncauto]").querySelectorAll("button").forEach((b) => { const on = (b.dataset.v === "1") === i.auto; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); });
      $("#syncNote").hidden = !i.connected;
      say(i.connected ? `Folder: ${i.name}\nAccess: ${i.perm === "granted" ? "allowed" : "needs your permission (press Sync now)"}\nLast sync: ${i.last || "not synced yet"}` : "Not connected. Nothing leaves this browser unless you choose a folder.");
    };
    await draw();
    const onMsg = (e) => { if (!document.body.contains(g)) { removeEventListener("iamsync", onMsg); return; } if (e.detail === "changed") { refreshSaved(); } else draw(); };
    addEventListener("iamsync", onMsg);
    $("#syncConnect").addEventListener("click", async () => { try { await sync.connect(); } catch (e) { if (e && e.name !== "AbortError") say(`Couldn't use that folder: ${e.message}`); } draw(); });
    $("#syncNow").addEventListener("click", async () => { say("Syncing…"); await sync.syncNow(true); draw(); });
    $("#syncOff").addEventListener("click", async () => { await sync.disconnect(); draw(); });
    $("[data-syncauto]").addEventListener("click", async (e) => { const b = e.target.closest("button"); if (!b) return; await sync.setAuto(b.dataset.v === "1"); draw(); });
  })();
  refreshSaved();
}
