// Keyboard shortcuts: the ? sheet, plus a few single-key and Ctrl/Cmd+Enter shortcuts.
// Written the way this computer writes them: Ctrl + K, or ⌘ K on a Mac.
import { h } from "./builder.js";

export const isMac = /Mac/i.test(navigator.platform || navigator.userAgent || "");
const WORDS = { Ctrl: isMac ? "Command" : "Ctrl", Alt: isMac ? "Option" : "Alt", Shift: "Shift", Enter: "Enter", Esc: "Escape", "←": "Left arrow", "→": "Right arrow", "?": "Question mark (Shift + /)" };
// "Ctrl+K" -> a <kbd>. On a Mac Ctrl becomes ⌘ and the keys sit side by side.
export function keycap(spec) {
  const parts = spec.split("+"), kbd = h("kbd", { title: parts.map((p) => WORDS[p] || p).join(" + ") });
  parts.forEach((p, i) => {
    const mac = isMac ? { Ctrl: "⌘", Alt: "⌥", Shift: "⇧" }[p] : null;
    if (i) kbd.append(isMac ? " " : " + ");
    kbd.append(mac ? h("span", { class: "glyph" }, mac) : p);
  });
  return kbd;
}

const GROUPS = [
  ["Anywhere", [["Find a tool", ["Ctrl+K", "/"]], ["Show these shortcuts", ["?"]], ["Previous or next tool", ["[", "]"]], ["Copy the main result of a tool", ["Ctrl+Enter"]], ["Close a dialog or menu", ["Esc"]]]],
  ["Merge CSV counts", [["Select a row or heading", ["Enter"]], ["Collapse or expand a heading", ["←", "→"]]]],
];

// opts: { tools: [{ id }], current: () => id, go: (id) => void, openJump: () => void }
export function installShortcuts({ tools, current, go, openJump }) {
  const dlg = h("dialog", { id: "keysDlg", class: "about", "aria-label": "Keyboard shortcuts" },
    h("h2", {}, "Keyboard shortcuts"),
    ...GROUPS.flatMap(([title, rows]) => [h("h3", { class: "khead" }, title), ...rows.map(([label, keys]) => h("div", { class: "krow" }, h("span", {}, label), h("span", { class: "kkeys" }, keys.map(keycap))))]),
    h("p", { class: "hint", style: "margin-top:10px" }, "Single keys such as ? / [ ] only work when you aren't typing in a box."),
    h("div", { class: "line" }, h("span", { class: "spacer" }), h("button", { class: "btn pri", autofocus: true, onclick: () => dlg.close() }, "Close")));
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg);
  const toggle = () => (dlg.open ? dlg.close() : dlg.showModal());

  const typing = (t) => t && (t.isContentEditable || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || (t.tagName === "INPUT" && !/^(checkbox|radio|button|submit|reset|range|color|file|image)$/i.test(t.type)));
  const visible = (el) => el.offsetParent !== null && !el.disabled;
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented) return;
    // Ctrl/Cmd+Enter: press the tool's main Copy button, even while typing in a box
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key === "Enter") {
      if (document.querySelector("dialog:modal")) return;
      const b = [...document.querySelectorAll("#acts .btn.primary, main .btn.primary")].find(visible);
      if (b) { e.preventDefault(); b.click(); }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!["?", "/", "[", "]"].includes(e.key) || typing(e.target)) return;
    if (e.key === "?") { e.preventDefault(); toggle(); return; }
    if (document.querySelector("dialog:modal")) return;
    e.preventDefault();
    if (e.key === "/") { openJump(); return; }
    const i = tools.findIndex((t) => t.id === current()), n = tools.length;
    if (i >= 0) go(tools[(i + (e.key === "]" ? 1 : -1) + n) % n].id);
  });
  return { open: () => { if (!dlg.open) dlg.showModal(); } };
}
