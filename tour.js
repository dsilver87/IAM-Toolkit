// First-run tour: a short dialog shown once on a fresh install, and again from the menu or the command palette.
import { h } from "./builder.js";

const isMac = /Mac/i.test(navigator.platform || navigator.userAgent || "");
const PALETTE = isMac ? "⌘K" : "Ctrl K";

export const TOUR_STEPS = [
  ["Welcome to IAM Toolkit", "Small tools for Saviynt, Entra and CSV work. Everything runs in this browser, offline. Nothing you paste is sent anywhere and there is no sign-in."],
  ["Find anything fast", `Press ${PALETTE} to search tools, actions, saved workspaces and saved workflows. Type a few words and press Enter.`],
  ["Tools talk to each other", "Most outputs have a Send to ▾ menu that puts the text into another tool: a column from Merge CSV into the List editor, a list into Compare, and so on. Copy and Download are in the same place everywhere."],
  ["Keep your work", "Workspaces (in the menu at the bottom left) save what you have typed into the tools you opened and bring it back later. Export a backup from Settings before big changes."],
  ["Make it yours", "Settings has light and dark themes, accent colours and a Compact density. Press ? for the keyboard shortcuts, and open the User guide any time for the detail."],
];

export function initTour(dlg, { done }) {
  let i = 0;
  const close = () => { try { dlg.close(); } catch {} };
  function draw() {
    const [title, body] = TOUR_STEPS[i], last = i === TOUR_STEPS.length - 1;
    dlg.replaceChildren(
      h("div", { class: "tourstep hint" }, `Step ${i + 1} of ${TOUR_STEPS.length}`),
      h("h2", { class: "tourh" }, title),
      h("p", { class: "tourp" }, body),
      h("div", { class: "tourdots", "aria-hidden": "true" }, TOUR_STEPS.map((_, k) => h("span", { class: k === i ? "on" : "" }))),
      h("div", { class: "line", style: "margin-top:14px" },
        ...(last ? [] : [h("button", { class: "btn", onclick: close }, "Skip")]),
        h("span", { class: "spacer" }),
        ...(i > 0 ? [h("button", { class: "btn", onclick: () => { i--; draw(); } }, "Back")] : []),
        h("button", { class: "btn pri", autofocus: true, onclick: () => { if (last) close(); else { i++; draw(); } } }, last ? "Done" : "Next")));
    const b = dlg.querySelector("button.pri"); if (b) b.focus();
  }
  dlg.addEventListener("close", () => { done && done(); });
  return { open() { i = 0; draw(); if (!dlg.open) dlg.showModal(); } };
}
