// One status message for a tool, shown in the middle of the button row: what just happened, with an Undo when there is one.
import { h } from "./builder.js";
export function createStatus() {
  const el = h("span", { class: "st", role: "status", "aria-live": "polite", hidden: true });
  let timer;
  function clear() { clearTimeout(timer); el.hidden = true; el.replaceChildren(); }
  // kind: ok (green), bad (red), neu (plain). ttl: fade after this many ms; omit to keep until the next action.
  function show(text, { kind = "ok", undo = null, ttl = 0 } = {}) {
    clearTimeout(timer); el.className = "st " + kind;
    el.replaceChildren(text, ...(undo ? [" · ", h("button", { class: "stundo", onclick: () => { clear(); undo(); } }, "Undo")] : []));
    el.hidden = false; if (ttl) timer = setTimeout(clear, ttl);
  }
  return { el, show, clear };
}

// The standard Copy button: copies get(), then says so in the row. what = e.g. "42 members" for a more useful message.
export function copyButton(status, get, { cls = "primary", what = "", title = "Copy to the clipboard" } = {}) {
  return h("button", { class: "btn " + cls, title, onclick: () => { try { navigator.clipboard.writeText(get()); } catch {} status.show("✓ Copied" + (what ? " " + (typeof what === "function" ? what() : what) : ""), { kind: "neu", ttl: 2000 }); } }, "Copy");
}
