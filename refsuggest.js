import { attachSuggest } from "./suggest.js";
import { refCache, tablesFor, openReferenceAt } from "./reference.js";
import { endpointRank } from "./lib/reference.js";

// Suggest the values of the Reference tables bound to this attribute or column (employeeType, departmentname...) in a text box.
// Does nothing when no table is bound to it, so it is safe to call for every input.
// For in / not in boxes: the value is a comma list, so suggest for the item being typed (after the last comma) and leave out ones already in the list.
const splitList = (v) => { const i = String(v).lastIndexOf(","); return { head: String(v).slice(0, i + 1), cur: String(v).slice(i + 1).trimStart() }; };
export function suggestRef(inp, attr, { list = false } = {}) {
  const attach = (tabs) => {
    const rows = () => { const seen = new Set(); return tablesFor(attr).flatMap((t) => t.rows).filter((r) => !seen.has(r.name) && seen.add(r.name)); };
    attachSuggest(inp, rows, { rank: (typed, opts) => { if (!list) return endpointRank(typed, opts); const { head, cur } = splitList(typed), used = new Set(head.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean)); return endpointRank(cur, opts).filter((n) => !used.has(n.toLowerCase())); },
      ...(list ? { onPick: (v) => { const { head } = splitList(inp.value); inp.value = head + (head && !head.endsWith(" ") ? " " : "") + v; inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true })); } } : {}), hint: (n) => rows().find((r) => r.name === n)?.key ? "key " + rows().find((r) => r.name === n).key : "",
      footer: { label: `Manage ${tabs[0].title.toLowerCase()}…`, empty: `No ${tabs[0].title.toLowerCase()} saved yet. Add some in Reference tables…`, onClick: () => openReferenceAt(tabs[0].id) } });
  };
  const tabs = tablesFor(attr);
  if (tabs.length) { attach(tabs); return inp; }
  // The Reference tables data loads a moment after the page does, so a box drawn straight away (a restored rule, say) has nothing to attach to yet. Look again when it is focused.
  const late = () => { const t = tablesFor(attr); if (!t.length) return; inp.removeEventListener("focus", late); inp.removeEventListener("click", late); attach(t); inp.dispatchEvent(new Event("focus")); };
  inp.addEventListener("focus", late); inp.addEventListener("click", late);
  return inp;
}
