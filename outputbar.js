// The standard header for anything a tool produces: label and note on the left; on the right, any tool-specific controls,
// then Send to, Download and Copy, always in that order. Copy is the filled button.
import { h } from "./builder.js";
import { copyButton } from "./status.js";
import { sendMenu } from "./sendto.js";

export function download(name, text, type = "text/plain") {
  const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" })), download: name });
  document.body.append(a); a.click(); a.remove();
}

// lead: extra controls placed just before Send to (for example a "From" drop-down).
// get(): the text. filename: a string or function; leave out for no Download. self: this tool's id, so Send to leaves it out.
export function outputBar({ label, note = null, lead = [], get, filename = null, self = "", send = true, status, what = "", copyTitle = "Copy to the clipboard" }) {
  const dl = filename ? h("button", { class: "btn", title: "Save as a text file", onclick: () => {
    const t = get(); if (!t) { status.show("Nothing to download yet", { kind: "neu", ttl: 2500 }); return; }
    download(typeof filename === "function" ? filename() : filename, t.endsWith("\n") ? t : t + "\n"); status.show("✓ Downloaded", { kind: "neu", ttl: 2500 });
  } }, "Download") : null;
  const bar = h("div", { class: "head" }, h("span", { class: "label" }, label), ...(note ? [note] : []), h("span", { class: "spacer" }), ...lead,
    ...(send ? [sendMenu(get, { self, status })] : []), ...(dl ? [dl] : []), copyButton(status, get, { title: copyTitle, what }));
  // bar.refresh(): turn Send to, Download and Copy off while there is nothing to send. Call it after the text changes.
  bar.refresh = () => { const none = !get(); bar.querySelectorAll("button").forEach((b) => { if (!lead.includes(b)) b.disabled = none; }); };
  return bar;
}
