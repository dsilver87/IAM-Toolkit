// Accessibility pass for dynamically built UI: icon-only buttons and unlabelled inputs get an accessible name
// (from their tooltip or placeholder), and the active tab / pill is marked with aria-current.
// The words next to a control (its caption), used as its name when nothing else names it: the nearest text before it, or just after it ("values").
function nearText(el) {
  const grab = (n) => {
    if (!n) return "";
    if (n.nodeType === 3) return n.textContent.trim();
    if (n.nodeType !== 1 || /^(SELECT|INPUT|TEXTAREA|BUTTON|SCRIPT|STYLE)$/.test(n.tagName)) return "";
    return n.textContent.trim();
  };
  const ok = (t) => t && t.length <= 40 && !/^[\s\d.,:;()→·-]*$/.test(t);
  for (let node = el, depth = 0; node && depth < 3 && node.tagName !== "MAIN"; node = node.parentElement, depth++) {
    for (let s = node.previousSibling, k = 0; s && k < 3; s = s.previousSibling, k++) { const t = grab(s); if (ok(t)) return t.replace(/[:：]\s*$/, ""); if (s.nodeType === 1 && /^(SELECT|INPUT|TEXTAREA)$/.test(s.tagName)) break; }
    const nx = grab(node.nextSibling); if (depth === 0 && ok(nx)) return nx;
  }
  return "";
}

export function installA11y(root = document.body) {
  const fix = (scope) => {
    scope.querySelectorAll("button:not([aria-label]), input:not([aria-label]), select:not([aria-label]), textarea:not([aria-label])").forEach((el) => {
      if (el.closest("label")) return;                       // already named by its label text
      if (el.tagName === "BUTTON" && el.textContent.trim().length > 1) return;
      const name = el.getAttribute("title") || el.getAttribute("placeholder")
        || (el.readOnly ? (el.closest(".panel")?.querySelector(".label")?.textContent.trim() || "Result") : "");
      const nm = name || (el.tagName === "SELECT" || (el.tagName === "INPUT" && el.type !== "checkbox" && el.type !== "radio" && el.type !== "file") ? nearText(el) : "");
      if (nm) el.setAttribute("aria-label", nm);
    });
    scope.querySelectorAll("th:empty").forEach((th) => { const s = document.createElement("span"); s.className = "srtxt"; s.textContent = "Actions"; th.append(s); });
    scope.querySelectorAll("nav button, .tool, .seg .pill").forEach((b) => { if (b.classList.contains("on")) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
  };
  let queued = false;
  const run = () => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; fix(root); }); };
  new MutationObserver(run).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  fix(root);
}
