// "Send to" menu: put a tool's output into another tool. Destinations are defined once here.
// A destination either has a handoff key (the tool listens for it) or picks a text box in the tool's page.
import { h } from "./builder.js";
import { send } from "./handoff.js";
import { moreMenu } from "./moremenu.js";

const nth = (n) => (view) => view.querySelectorAll("textarea")[n] || null;
export const DESTS = [
  { label: "Lists · List A", tool: "tools-lists", key: "lists-a" },
  { label: "Lists · List B", tool: "tools-lists", pick: nth(1) },
  { label: "Workflows · Input", tool: "tools-workflows", key: "workflows-input" },
  { label: "Diff · Original", tool: "tools-diff", pick: nth(0) },
  { label: "Diff · Changed", tool: "tools-diff", pick: nth(1) },
  { label: "JSON · Input", tool: "tools-json", pick: nth(0) },
  { label: "Base64 / URL · Input", tool: "decoders-base64-url", pick: nth(0) },
  { label: "JWT · Token", tool: "decoders-jwt", pick: nth(0) },
];
let hook = null;   // set by the panel: { ensure(id) -> view, go(id) }
export const setSendHook = (h2) => { hook = h2; };

// Returns an error message, or "" when sent.
export function sendText(dest, text) {
  if (!hook) return "Not ready yet";
  if (dest.key) { send(dest.key, text); hook.go(dest.tool); return ""; }
  const view = hook.ensure(dest.tool), el = view && dest.pick(view);
  if (!el) return `Couldn't find the box in ${dest.label.split(" · ")[0]}`;
  el.value = text; el.dispatchEvent(new Event("input", { bubbles: true })); hook.go(dest.tool);
  return "";
}

// A "Send to ▾" button. get() returns the text to send (empty = nothing happens). self = this tool's id, left out of the list.
export function sendMenu(get, { self = "", status = null, left = false } = {}) {
  const items = DESTS.filter((d) => d.tool !== self).map((d) => [d.label, false, () => {
    const t = get(); if (!t) { if (status) status.show("Nothing to send yet", { kind: "neu", ttl: 2500 }); return; }
    const err = sendText(d, t); if (err && status) status.show(err, { kind: "bad", ttl: 4000 });
  }]);
  return moreMenu(items, { label: "Send to ▾", title: "Send to another tool", left });
}
