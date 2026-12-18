import { h } from "./builder.js";
import { highlightCsv } from "./highlight.js";
import { createStatus } from "./status.js";
import { fileNameField } from "./filenamefield.js";
import { numberedFileNames } from "./lib/filename.js";
import { analyze, buildCsv, splitList, fileName } from "./lib/groupcsv.js";

const download = (name, csv) => { const a = h("a", { href: URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" })), download: name }); document.body.append(a); a.click(); a.remove(); };
const rowsFor = (s, min, max) => Math.min(max, Math.max(min, String(s).split("\n").length + 1));

export function createGroupCsvView() {
  let text = "", mode = "add", group = "", split = 0, fileBase = "", undoSnap = null, files = [], names = [];
  const area = h("textarea", { rows: 6, style: "width:100%;box-sizing:border-box", spellcheck: "false", placeholder: "jane.smith@example.edu.au\nsam.lee@example.edu.au\n9832aad8-e4fe-496b-a604-95c6ef01ae75", "aria-label": "Members",
    oninput: (e) => { text = e.target.value; undoSnap = null; status.clear(); draw(); } });
  const status = createStatus();
  async function readFile(f) {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { status.show(`${f.name} is over 5 MB — too large to import here.`, { kind: "bad" }); return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    const enc = buf[0] === 0xff && buf[1] === 0xfe ? "utf-16le" : buf[0] === 0xfe && buf[1] === 0xff ? "utf-16be" : "utf-8";
    undoSnap = { text, fileBase }; fileBase = f.name.replace(/\.[^.]+$/, "");
    text = (text.trim() ? text.replace(/\s*$/, "\n") : "") + new TextDecoder(enc).decode(buf).replace(/^﻿/, ""); area.value = text;
    const n = analyze(text).valid.length; draw(); status.show(`Read ${f.name}: ${n} valid member${n === 1 ? "" : "s"} in the list now`, { undo, ttl: 8000 });
  }
  function setText(next, why) { undoSnap = { text, fileBase }; text = next; area.value = text; draw(); status.show(why, { undo, ttl: 8000 }); }
  function undo() { if (!undoSnap) return; text = undoSnap.text; fileBase = undoSnap.fileBase; area.value = text; undoSnap = null; draw(); status.show("Undone", { kind: "neu", ttl: 2000 }); }
  const fileInput = h("input", { type: "file", accept: ".csv,.txt,.tsv,text/csv,text/plain", style: "display:none", onchange: async (e) => { await readFile(e.target.files[0]); e.target.value = ""; } });
  const modeSw = h("div", { class: "segmented", role: "group", "aria-label": "Operation" }, [["add", "Add"], ["remove", "Remove"]].map(([v, l]) => h("button", { "data-mode": v, onclick: () => { mode = v; draw(); } }, l)));
  const groupInp = h("input", { style: "width:200px", placeholder: "optional, e.g. Library staff", maxlength: "60", spellcheck: "false", "aria-label": "Group name", oninput: (e) => { group = e.target.value; draw(); } });
  const splitInp = h("input", { type: "number", min: "2", style: "width:70px", placeholder: "off", "aria-label": "Split every N members", oninput: (e) => { split = parseInt(e.target.value, 10) || 0; draw(); } });
  const fname = fileNameField({ onInput: () => draw() });
  const preview = h("span", { class: "mono" }), checkEl = h("div", { class: "chkwrap" }), outEl = h("div", { class: "panel" });

  // Buttons live in the workspace's button row.
  const copyBtn = h("button", { class: "btn", onclick: (e) => { if (files.length !== 1) return; navigator.clipboard.writeText(buildCsv(files[0])); status.show(`✓ Copied ${files[0].length} members`, { kind: "neu", ttl: 2000 }); } }, "Copy");
  const dlBtn = h("button", { class: "btn pri", onclick: () => files.forEach((f, i) => setTimeout(() => download(names[i], buildCsv(f)), i * 300)) }, "Download");
  const toolbar = h("div", { class: "line", style: "margin:0;width:100%" },
    h("button", { class: "btn", onclick: () => fileInput.click() }, "Import file…"),
    h("button", { class: "btn", onclick: () => { if (!text) return; undoSnap = { text, fileBase }; text = ""; fileBase = ""; area.value = ""; draw(); status.show("Cleared the list", { undo }); } }, "Clear"),
    status.el, h("span", { class: "spacer" }), copyBtn, dlBtn, fileInput);

  // The first lines of a file for the preview: at most 40, with a note when there are more.
  const previewOf = (f) => { const lines = buildCsv(f).split(/\r?\n/).filter((l, i, all) => l !== "" || i < all.length - 1); return lines.length > 41 ? lines.slice(0, 41).join("\n") + `\n… (${f.length} members in total)` : lines.join("\n"); };
  function draw() {
    [...modeSw.children].forEach((b) => b.classList.toggle("on", b.dataset.mode === mode));
    area.rows = rowsFor(text, 5, 14);
    const r = analyze(text); files = splitList(r.valid, split); const n = r.valid.length;
    names = files.map((_, i) => fileName(group.trim() || fileBase, mode, i + 1, files.length));
    if (fname.value().trim()) names = numberedFileNames(fname.value(), "", files.length);
    fname.setPlaceholder(files.map((_, i) => fileName(group.trim() || fileBase, mode, i + 1, files.length))[0] || fileName(group.trim() || fileBase, mode, 1, 1));
    preview.textContent = names[0] || fileName(group.trim() || fileBase, mode, 1, 1);
    copyBtn.hidden = files.length !== 1 || !n; dlBtn.hidden = !n; dlBtn.textContent = files.length > 1 ? `Download all ${files.length}` : "Download";
    const lines = [];
    if (!text.trim()) lines.push(h("div", { class: "hint", style: "margin-top:6px" }, "Paste or import some members to begin."));
    else {
      lines.push(h("div", { class: "chk " + (n >= 2 ? "ok" : "warn") }, `${n} valid${r.dups ? ` · ${r.dups} duplicate${r.dups === 1 ? "" : "s"} removed` : ""}`));
      if (n === 1) lines.push(h("div", { class: "chk warn" }, "Entra needs at least two members in the file to upload it."));
      if (n === 0) lines.push(h("div", { class: "chk warn" }, "Nothing valid to put in the file yet."));
      if (r.invalid.length) lines.push(h("div", { class: "chk bad" }, `${r.invalid.length} not a valid UPN or object ID, left out of the file: ${r.invalid.slice(0, 8).join(", ")}${r.invalid.length > 8 ? ` … and ${r.invalid.length - 8} more` : ""} `,
        h("button", { class: "btn", style: "margin-left:6px", onclick: () => setText(r.valid.join("\n"), `Removed ${r.invalid.length} invalid entr${r.invalid.length === 1 ? "y" : "ies"} from the list`) }, "Remove invalid")));
    }
    checkEl.replaceChildren(...lines);
    if (!n) { outEl.replaceChildren(h("span", { class: "label" }, "CSV output"), h("div", { class: "hint", style: "margin-top:4px" }, "Nothing to download yet.")); return; }
    outEl.replaceChildren(h("span", { class: "label" }, "CSV output"),
      files.length > 1 ? h("div", {}, files.map((f, i) => h("div", { class: "line", style: "margin-top:6px" }, h("span", { class: "mono" }, names[i]), h("span", { class: "hint" }, `${f.length} member${f.length === 1 ? "" : "s"}`), h("span", { class: "spacer" }),
          h("button", { class: "btn", onclick: () => download(names[i], buildCsv(f)) }, "Download")))) : null,
      files.length > 1 ? h("div", { class: "hint", style: "margin-top:8px" }, `Preview of ${names[0]} (file 1 of ${files.length})`) : null,
      h("pre", { style: "margin-top:6px;max-height:240px;overflow:auto;word-break:normal;white-space:pre" }, ...highlightCsv(previewOf(files[0]))),
      h("div", { class: "hint", style: "margin-top:6px" }, `Upload in the Entra admin center: Groups → All groups → the group → Members → Bulk operations → ${mode === "remove" ? "Remove members" : "Import members"}. Results are under Users → Bulk operation results.`));
  }

  const dropZone = h("div", { class: "dropzone" }, h("div", { class: "big" }, "Drop file here"), h("div", { class: "hint" }, "Its members are added to the list"));
  const inputPanel = h("div", { class: "panel dropwrap" },
    h("div", { class: "hint", style: "margin-bottom:6px" }, "Paste UPNs or object IDs (one per line, or a column from Excel), or import a file. An Entra members export works too."), area, checkEl,
    h("div", { class: "line", style: "margin-top:8px" }, h("label", { class: "hint" }, "Group name ", groupInp), modeSw, h("span", { class: "hint" }, "→"), preview),
    fname.el,
    h("details", { class: "fopts" }, h("summary", {}, "File options"),
      h("div", { class: "line" }, h("label", { class: "hint" }, "Split into files of ", splitInp, " members"), h("span", { class: "hint" }, "Entra can time out on very long imports; leave this off unless you need batches."))),
    dropZone);
  let depth = 0; const root = h("div", {}, inputPanel, outEl); root.toolbar = toolbar;
  const isFiles = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files") && root.offsetParent !== null;   // only while this view is showing
  const over = (on) => inputPanel.classList.toggle("over", on);
  document.addEventListener("dragenter", (e) => { if (isFiles(e)) { depth++; over(true); } });
  document.addEventListener("dragover", (e) => { if (isFiles(e)) e.preventDefault(); });
  document.addEventListener("dragleave", (e) => { if (isFiles(e) && --depth <= 0) { depth = 0; over(false); } });
  document.addEventListener("drop", async (e) => { if (!isFiles(e)) return; e.preventDefault(); depth = 0; over(false); const f = e.dataTransfer.files[0]; if (f) await readFile(f); });
  draw();
  return root;
}
