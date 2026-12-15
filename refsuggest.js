import { attachSuggest } from "./suggest.js";
import { refCache, tablesFor, openReferenceAt } from "./reference.js";
import { endpointRank } from "./lib/reference.js";

// Suggest the values of the Reference tables bound to this attribute or column (employeeType, departmentname...) in a text box.
// Does nothing when no table is bound to it, so it is safe to call for every input.
export function suggestRef(inp, attr) {
  const tabs = tablesFor(attr); if (!tabs.length) return inp;
  const rows = () => { const seen = new Set(); return tablesFor(attr).flatMap((t) => t.rows).filter((r) => !seen.has(r.name) && seen.add(r.name)); };
  attachSuggest(inp, rows, { rank: (typed, list) => endpointRank(typed, list), hint: (n) => rows().find((r) => r.name === n)?.key ? "key " + rows().find((r) => r.name === n).key : "",
    footer: { label: `Manage ${tabs[0].title.toLowerCase()}…`, empty: `No ${tabs[0].title.toLowerCase()} saved yet. Add some in References…`, onClick: () => openReferenceAt(tabs[0].id) } });
  return inp;
}
