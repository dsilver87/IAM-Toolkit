// Shared timezone choice (Time converter + Cron next runs), remembered in chrome.storage.local.
import { h } from "./builder.js";
import { allZones, systemZone, isValidZone } from "./lib/tz.js";
const KEY = "timeZoneSettings";
const state = { zone: systemZone(), pins: [], loaded: false };
const subs = new Set();
export const tzState = state;
export const onTzChange = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const save = async () => { try { await chrome.storage.local.set({ [KEY]: { zone: state.zone, pins: state.pins } }); } catch {} };
const emit = () => subs.forEach((f) => { try { f(); } catch {} });
export async function loadTz() {
  if (state.loaded) return state;
  try { const s = (await chrome.storage.local.get(KEY))[KEY];
    if (s && isValidZone(s.zone)) state.zone = s.zone;
    if (s && Array.isArray(s.pins)) state.pins = s.pins.filter(isValidZone).slice(0, 6); } catch {}
  state.loaded = true; emit(); return state;
}
try { chrome.storage.onChanged.addListener((ch, area) => { const n = area === "local" && ch[KEY] && ch[KEY].newValue; if (n && Array.isArray(n.pins)) { const pins = n.pins.filter(isValidZone).slice(0, 6); if (JSON.stringify(pins) !== JSON.stringify(state.pins)) { state.pins = pins; emit(); } } }); } catch {}   // pins changed by a sync or an import
export const setZone = (z) => { if (!isValidZone(z)) return; state.zone = z; save(); emit(); };
export const togglePin = (z) => { state.pins = state.pins.includes(z) ? state.pins.filter((x) => x !== z) : [...state.pins, z].slice(0, 6); save(); emit(); };

// Searchable zone picker: a text box with a datalist of every IANA zone. Commits only valid names.
export function zonePicker({ value, onPick, label = "Time zone" }) {
  const id = "tzl" + Math.random().toString(36).slice(2, 7);
  const err = h("span", { class: "err", style: "margin-left:6px" });
  const inp = h("input", { class: "mono", list: id, value, spellcheck: "false", "aria-label": label, placeholder: "Search e.g. Brisbane, London, UTC", style: "min-width:200px;flex:1",
    onfocus: (e) => e.target.select(),
    onchange: (e) => { const v = e.target.value.trim(); const hit = allZones().find((z) => z.toLowerCase() === v.toLowerCase().replace(/ /g, "_"))
        || (v && allZones().filter((z) => z.toLowerCase().includes(v.toLowerCase().replace(/ /g, "_"))).length === 1 ? allZones().find((z) => z.toLowerCase().includes(v.toLowerCase().replace(/ /g, "_"))) : null);
      if (hit) { err.textContent = ""; inp.value = hit; onPick(hit); } else { err.textContent = "Unknown zone"; } } });
  const dl = h("datalist", { id }, ...allZones().map((z) => h("option", { value: z })));
  return { el: h("span", { class: "tzpick" }, inp, dl, err), set: (v) => { inp.value = v; err.textContent = ""; } };
}
