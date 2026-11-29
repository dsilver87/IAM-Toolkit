// Accessibility pass for dynamically built UI: icon-only buttons and unlabelled inputs get an accessible name
// (from their tooltip or placeholder), and the active tab / pill is marked with aria-current.
export function installA11y(root = document.body) {
  const fix = (scope) => {
    scope.querySelectorAll("button:not([aria-label]), input:not([aria-label]), select:not([aria-label]), textarea:not([aria-label])").forEach((el) => {
      if (el.closest("label")) return;                       // already named by its label text
      if (el.tagName === "BUTTON" && el.textContent.trim().length > 1) return;
      const name = el.getAttribute("title") || el.getAttribute("placeholder")
        || (el.readOnly ? (el.closest(".panel")?.querySelector(".label")?.textContent.trim() || "Result") : "");
      if (name) el.setAttribute("aria-label", name);
    });
    scope.querySelectorAll("nav button, .tool, .seg .pill").forEach((b) => { if (b.classList.contains("on")) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
  };
  let queued = false;
  const run = () => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; fix(root); }); };
  new MutationObserver(run).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  fix(root);
}
