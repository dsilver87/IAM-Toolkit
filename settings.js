// Settings form, shared by the pop-up in panel.html and the extension options page.
// Styled like Runbook Recorder's Settings: section headings, full-width selects, Cancel / Save.
const KINDS = [["saviynt", "Saviynt rules"], ["entra", "Entra user rules"], ["entra-device", "Entra device rules"], ["graph-query", "MS Graph queries"], ["graph-batch", "MS Graph batches"], ["saviynt-csv", "Saviynt CSV sets and templates"], ["account-csv","Account import column sets"],["ref-endpoint","References: endpoints"],["ref-employeetype","References: employee types"], ["ref-ctable","References: your own tables"], ["ref-crow","References: your own table values"],["fill-item", "Snippets"]];
import { buildBackup, parseBackup, mergeSaved } from "./lib/backup.js";
const load = async () => (await chrome.storage.local.get("savedRules")).savedRules || [];

const TEMPLATE = `
  <section class="grp">
    <h4>Appearance</h4>
    <div class="srow2"><div class="st"><b>Theme</b><span class="sub">Follow the system, or pick light or dark.</span></div>
      <select id="setTheme" aria-label="Theme"><option value="system">System (default)</option><option value="light">Light</option><option value="dark">Dark</option></select></div>
  </section>
  <section class="grp">
    <h4>Side panel</h4>
    <div class="srow2"><div class="st"><b>Show examples in the side panel</b><span class="sub">Example rules and snippets beside each builder.</span></div>
      <input type="checkbox" id="setExamples" checked hidden>
      <div class="seg" role="radiogroup" aria-label="Show examples in the side panel" data-seg="setExamples"><button type="button" role="radio" data-v="1">On</button><button type="button" role="radio" data-v="0">Off</button></div></div>
  </section>
  <section class="grp">
    <h4>Saved items</h4>
    <div data-saved-list></div>
    <div class="clearall"><span class="sub">Removes every saved item above.</span><button type="button" class="btn danger" data-clear>Clear all</button></div>
  </section>
  <section class="grp">
    <h4>Backup</h4>
    <div class="line"><button type="button" class="btn" data-export>Export backup…</button><button type="button" class="btn" data-import>Import backup…</button><input type="file" accept="application/json,.json" data-file hidden></div>
    <p class="sub" data-bkmsg>Backup covers saved items, Reference tables dropdown orders and the theme. Saved items live only in this browser profile.</p>
  </section>
  <div class="actions"><button type="button" class="btn" data-cancel>Cancel</button><button type="button" class="btn pri" data-save>Save</button></div>`;

export async function renderSettings(root, { onDone } = {}) {
  root.classList.add("sform");
  root.replaceChildren(...new DOMParser().parseFromString(TEMPLATE, "text/html").body.childNodes); // static markup, no user data
  const $ = (s) => root.querySelector(s);
  // On/Off segmented switches drive a hidden checkbox, so the rest of the form reads one value as before.
  const paintSegs = () => root.querySelectorAll("[data-seg]").forEach((g) => { const on = $("#" + g.dataset.seg).checked; g.querySelectorAll("button").forEach((b) => { const sel = (b.dataset.v === "1") === on; b.classList.toggle("on", sel); b.setAttribute("aria-checked", String(sel)); }); });
  root.querySelectorAll("[data-seg] button").forEach((b) => b.addEventListener("click", () => { $("#" + b.closest("[data-seg]").dataset.seg).checked = b.dataset.v === "1"; paintSegs(); }));
  paintSegs();

  async function refreshSaved() {
    const all = await load(), box = $("[data-saved-list]");
    box.replaceChildren(...KINDS.map(([kind, label]) => {
      const n = all.filter((s) => s.kind === kind).length;
      const row = document.createElement("div"); row.className = "srow2";
      const t = document.createElement("span"); t.textContent = label;
      const c = document.createElement("span"); c.className = "n"; c.textContent = String(n);
      const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.textContent = "Clear"; b.disabled = n === 0;
      b.addEventListener("click", async () => {
        if (!confirm(`Delete ${n} saved ${label.toLowerCase()}?`)) return;
        await chrome.storage.local.set({ savedRules: (await load()).filter((s) => s.kind !== kind) }); refreshSaved();
      });
      row.append(t, c, b); return row;
    }));
    $("[data-clear]").disabled = all.length === 0;
  }

  $("#setTheme").value = localStorage.getItem("theme") || "system";
  chrome.storage.local.get("showExamples").then((r) => { $("#setExamples").checked = r.showExamples !== false; paintSegs(); }).catch(() => {});

  $("[data-clear]").addEventListener("click", async () => {
    if (!confirm("Delete ALL saved items?")) return;
    await chrome.storage.local.set({ savedRules: [] }); await chrome.storage.local.remove("drafts"); refreshSaved();
  });
  const msg = (t) => { $("[data-bkmsg]").textContent = t; };
  $("[data-export]").addEventListener("click", async () => {
    const text = buildBackup({ savedRules: await load(), theme: localStorage.getItem("theme"), refOrder: (await chrome.storage.local.get("refOrder")).refOrder || null }, chrome.runtime.getManifest().version);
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
    msg(`Imported ${m.added} saved item${m.added === 1 ? "" : "s"}` + (m.duplicates ? `, ${m.duplicates} already there` : "") + (r.skipped ? `, ${r.skipped} skipped (not recognised)` : "") + ".");
    refreshSaved();
  });
  $("[data-cancel]").addEventListener("click", () => onDone ? onDone(false) : renderSettings(root));
  $("[data-save]").addEventListener("click", async () => {
    const theme = $("#setTheme").value;
    try { await chrome.storage.local.set({ showExamples: $("#setExamples").checked }); } catch {}
    if (theme === "system") { localStorage.removeItem("theme"); document.documentElement.removeAttribute("data-theme"); }
    else { localStorage.setItem("theme", theme); document.documentElement.setAttribute("data-theme", theme); }
    if (onDone) onDone(true);
    else { await renderSettings(root); const n = document.createElement("p"); n.className = "sub"; n.textContent = "Saved."; root.querySelector(".actions").before(n); }
  });
  refreshSaved();
}
