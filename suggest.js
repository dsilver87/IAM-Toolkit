import { rankOptions } from "./lib/suggest.js";

// A suggestion list for a text box, replacing the browser's own <datalist> (which matches in its own way and differs between browsers).
// getOptions: () => string[]; onPick(value) runs when an option is chosen (default: put it in the box and fire an input event).
// keep: true for a box that is taken out of the page and put back (a view keeps it for its whole life): the list is then not torn down when the box is detached.
// getOptions(typed) may use the typed text (to match by key, say). hint(option) adds a muted note on the right; footer {label, onClick} adds a link row at the end.
export function attachSuggest(inp, getOptions, { onPick, max = 200, clearOnEsc = false, hint = null, footer = null, rank = null, keep = false } = {}) {
  const pop = document.createElement("div");
  pop.className = "sug"; pop.setAttribute("role", "listbox"); pop.hidden = true; pop.id = "sug" + Math.random().toString(36).slice(2, 8);
  document.body.append(pop);
  inp.setAttribute("role", "combobox"); inp.setAttribute("aria-autocomplete", "list"); inp.setAttribute("aria-expanded", "false"); inp.setAttribute("aria-controls", pop.id); inp.setAttribute("autocomplete", "off");
  let items = [], active = -1;
  const close = () => { pop.hidden = true; active = -1; inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); };
  const pick = (v) => { close(); if (onPick) onPick(v); else { inp.value = v; inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true })); } };
  const mark = () => { [...pop.children].forEach((c, i) => c.classList.toggle("on", i === active)); const el = pop.children[active]; if (el) { inp.setAttribute("aria-activedescendant", el.id); el.scrollIntoView({ block: "nearest" }); } };
  function open() {
    if (!inp.isConnected) return close();
    if (!pop.isConnected) document.body.append(pop);
    const typed = inp.dataset.held ? "" : inp.value;
    items = rank ? rank(typed, getOptions(typed)).slice(0, max) : rankOptions(typed, getOptions(typed), max);
    if (!items.length && !footer) return close();
    pop.replaceChildren(...items.map((o, i) => { const d = document.createElement("div"); d.className = "opt"; d.id = `${pop.id}-${i}`; d.setAttribute("role", "option");
      const t = document.createElement("span"); t.textContent = o; d.append(t); const hn = hint && hint(o);
      if (hn) { const k = document.createElement("span"); k.className = "hn"; k.textContent = hn; d.append(k); }
      d.addEventListener("mousedown", (e) => { e.preventDefault(); pick(o); }); return d; }),
      ...(footer ? [(() => { const d = document.createElement("div"); d.className = "opt foot"; d.textContent = items.length ? footer.label : footer.empty || footer.label; d.addEventListener("mousedown", (e) => { e.preventDefault(); close(); footer.onClick(); }); return d; })()] : []));
    const r = inp.getBoundingClientRect(), below = window.innerHeight - r.bottom, up = below < 200 && r.top > below;
    pop.style.left = `${Math.max(4, Math.min(r.left, window.innerWidth - 244))}px`; pop.style.minWidth = `${Math.max(220, r.width)}px`;
    pop.style.top = up ? "" : `${r.bottom + 2}px`; pop.style.bottom = up ? `${window.innerHeight - r.top + 2}px` : ""; pop.style.maxHeight = `${Math.max(120, Math.min(280, (up ? r.top : below) - 12))}px`;
    pop.hidden = false; inp.setAttribute("aria-expanded", "true");
    active = typed.trim() ? 0 : -1; mark();
  }
  pop.addEventListener("mousedown", (e) => e.preventDefault()); // using the list (scrollbar, padding) must not blur the box and close it
  inp.addEventListener("input", open); inp.addEventListener("focus", open); inp.addEventListener("click", () => { if (pop.hidden) open(); });
  inp.addEventListener("blur", close);
  inp.addEventListener("keydown", (e) => {
    if (pop.hidden) { if (e.key === "ArrowDown") { open(); e.preventDefault(); } return; }
    if (e.key === "ArrowDown") { active = (active + 1) % items.length; mark(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { active = (active <= 0 ? items.length : active) - 1; mark(); e.preventDefault(); }
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); e.stopImmediatePropagation(); pick(items[active]); }
    else if (e.key === "Escape") { if (clearOnEsc && inp.value) { inp.value = ""; inp.dispatchEvent(new Event("input", { bubbles: true })); } close(); e.stopPropagation(); }
    else if (e.key === "Tab") close();
  }, true);
  const onScroll = (e) => { if (e.target !== pop && !pop.contains(e.target)) close(); }; // scrolling the list itself, or arrowing through it, keeps it open
  window.addEventListener("scroll", onScroll, true); window.addEventListener("resize", close);
  // Coming back to the window or tab: the box keeps its focus but the list was closed when the window lost it, so open it again.
  const back = () => { if (document.activeElement === inp && pop.hidden && !document.hidden) open(); };
  window.addEventListener("focus", back); document.addEventListener("visibilitychange", back);
  const mo = new MutationObserver(() => { if (!keep && !inp.isConnected) { pop.remove(); mo.disconnect(); window.removeEventListener("scroll", onScroll, true); window.removeEventListener("resize", close); window.removeEventListener("focus", back); document.removeEventListener("visibilitychange", back); } });
  mo.observe(document.body, { childList: true, subtree: true });
  return inp;
}
