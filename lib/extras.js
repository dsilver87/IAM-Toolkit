// Smaller things that are saved in this browser and now travel in backups and the sync folder:
// the User import CSV quick adds, the Time converter's pinned zones, and two on/off preferences.

export const MAX_QUICK = 12, MAX_PINS = 6;
// What the quick adds are until you change them.
export const DEFAULT_QUICK = [["Identity", ["username", "firstname", "lastname", "email"]], ["Dates", ["startdate", "enddate"]], ["Job", ["employeeType", "title", "departmentname", "manager"]]].map(([n, c]) => ({ name: n, cols: c.join(",") }));

export function cleanQuickAdds(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const q of list) {
    if (!q || typeof q !== "object") continue;
    const name = String(q.name == null ? "" : q.name).replace(/\s+/g, " ").trim().slice(0, 24);
    const cols = String(q.cols == null ? "" : q.cols).split(",").map((c) => c.trim()).filter(Boolean).join(",").slice(0, 300);
    if (!name || !cols || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase()); out.push({ name, cols });
    if (out.length >= MAX_QUICK) break;
  }
  return out;
}
// Add incoming quick adds whose name isn't already used.
export function mergeQuickAdds(existing, incoming) {
  const out = cleanQuickAdds(existing); let added = 0;
  for (const q of cleanQuickAdds(incoming)) { if (out.length >= MAX_QUICK) break; if (!out.some((x) => x.name.toLowerCase() === q.name.toLowerCase())) { out.push(q); added++; } }
  return { list: out, added };
}

// Pinned time zones, as IANA names such as "Australia/Brisbane" or "UTC".
export function cleanPins(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const z of list) { if (typeof z === "string" && /^[A-Za-z0-9_+-]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(z) && z.length <= 40 && !out.includes(z)) out.push(z); if (out.length >= MAX_PINS) break; }
  return out;
}
export function mergePins(existing, incoming) {
  const out = cleanPins(existing); let added = 0;
  for (const z of cleanPins(incoming)) { if (out.length >= MAX_PINS) break; if (!out.includes(z)) { out.push(z); added++; } }
  return { list: out, added };
}
export const cleanBool = (v) => (typeof v === "boolean" ? v : null);
