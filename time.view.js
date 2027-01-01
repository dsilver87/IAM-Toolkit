import { h } from "./builder.js";
import { fmtUtc } from "./fmt.js";
import { tzState, loadTz, setZone, togglePin, onTzChange, zonePicker } from "./tzsettings.js";
import { fmtInZone, zoneTag, parseInZone, systemZone } from "./lib/tz.js";
import { fileTimeToDate, dateToFileTime } from "./lib/filetime.js";

const kv = (a, b) => h("div", { class: "kv" }, h("span", { class: "a" }, a),
  h("span", { class: "b", role: "button", tabindex: "0", title: "Click to copy", onclick: (e) => { navigator.clipboard.writeText(String(b)); const el = e.currentTarget; el.classList.add("copied"); setTimeout(() => el.classList.remove("copied"), 900); }, onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } } }, String(b)));
const zline = (d, z) => kv(z === tzState.zone ? "Selected" : "Pinned", `${fmtInZone(d.getTime(), z)}  ${zoneTag(d.getTime(), z)}  ${z}`);
const fmt = (d) => [zline(d, tzState.zone), ...tzState.pins.filter((z) => z !== tzState.zone).map((z) => zline(d, z)), kv("UTC", fmtUtc(d)), kv("ISO 8601", d.toISOString())];
const input = (v, on, extra = {}) => h("input", { class: "mono val", style: "width:100%;margin-top:6px", value: v, spellcheck: "false", oninput: (e) => on(e.target.value), ...extra });
const nowBtn = (cb) => h("button", { class: "btn", onclick: cb }, "Now");

export function createTimeView() {
  let epoch = String(Math.floor(Date.now() / 1000)), unit = "seconds", ft = dateToFileTime(new Date()).toString();
  let human = fmtInZone(Date.now(), tzState.zone);
  const root = h("div");
  const o1 = h("div"), o2 = h("div"), o3 = h("div");
  const i1 = input(epoch, (v) => { epoch = v; r1(); }, { "aria-label": "Unix time" }), i2 = input(ft, (v) => { ft = v; r2(); }, { "aria-label": "Windows file time" });
  const i3 = input(human, (v) => { human = v; r3(); }, { placeholder: "yyyy-mm-dd hh:mm:ss", "aria-label": "Date and time" });
  const unitSel = h("select", { onchange: (e) => { unit = e.target.value; r1(); } }, h("option", { value: "seconds" }, "seconds"), h("option", { value: "ms" }, "milliseconds"));
  function r1() { const n = Number(epoch); const d = new Date(unit === "seconds" ? n * 1000 : n);
    o1.replaceChildren(...(epoch.trim() !== "" && Number.isFinite(n) && !isNaN(d) ? fmt(d) : [h("div", { class: "err" }, "Not a valid number.")])); }
  function r2() { try { const d = fileTimeToDate(ft); o2.replaceChildren(...(isNaN(d) ? [h("div", { class: "err" }, "Resulting date is out of range.")] : fmt(d))); }
    catch { o2.replaceChildren(h("div", { class: "err" }, "Not a valid integer.")); } }
  function r3() { const p = parseInZone(human, tzState.zone);
    if (p.error) return o3.replaceChildren(h("div", { class: "err" }, p.error));
    const d = new Date(p.ms);
    o3.replaceChildren(
      ...(p.status === "gap" ? [h("div", { class: "warn" }, "⚠ That time doesn't exist in " + tzState.zone + " (clocks skip it for daylight saving). Showing the instant just after the change.")] : []),
      ...(p.status === "ambiguous" ? [h("div", { class: "warn" }, "⚠ That time happens twice in " + tzState.zone + " (clocks go back). Showing the first; the second is " + new Date(p.alt).toISOString() + ".")] : []),
      kv("Seconds", Math.floor(d.getTime() / 1000)), kv("Milliseconds", d.getTime()), kv("Windows FileTime", dateToFileTime(d).toString()), kv("UTC", fmtUtc(d))); }
  const pinsEl = h("div", { class: "line", style: "flex-wrap:wrap;gap:6px" });
  const picker = zonePicker({ value: tzState.zone, onPick: (z) => { setZone(z); } });
  const pinBtn = h("button", { class: "btn", title: "Keep this time zone in the list below so you can switch to it quickly", onclick: () => togglePin(tzState.zone) });
  const resetBtn = h("button", { class: "btn", title: "Use this computer's time zone", onclick: () => setZone(systemZone()) }, "This computer");
  const zoneHint = h("div", { class: "hint", style: "margin-top:4px" });
  function drawZone() {
    picker.set(tzState.zone); pinBtn.textContent = tzState.pins.includes(tzState.zone) ? "Unpin" : "Pin";
    zoneHint.textContent = "Used for every result below, and for Cron next runs. " + (tzState.zone === systemZone() ? "Matches this computer." : "This computer is " + systemZone() + ".");
    pinsEl.replaceChildren(...tzState.pins.map((z) => h("button", { class: "btn" + (z === tzState.zone ? " on" : ""), title: "Switch to " + z + " (right-click or ✕ to unpin)", onclick: () => setZone(z) }, z.split("/").pop().replace(/_/g, " "),
      h("span", { style: "margin-left:6px;opacity:.7", role: "button", "aria-label": "Unpin " + z, onclick: (e) => { e.stopPropagation(); togglePin(z); } }, "✕"))));
  }
  onTzChange(() => { drawZone(); human = i3.value; i3.value = human; r1(); r2(); r3(); });
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, resetBtn, pinBtn, h("span", { class: "hint" }, "Time zone for every result below and for Cron next runs"));
  loadTz();
  root.append(
    h("div", { class: "panel" }, h("div", { class: "head" }, h("span", { class: "label" }, "Time zone")), h("div", { class: "line", style: "margin-top:6px" }, picker.el), zoneHint, pinsEl),
    h("div", { class: "panel" }, h("div", { class: "head" }, h("span", { class: "label" }, "Unix timestamp → date"), h("span", { class: "spacer" }), unitSel,
      nowBtn(() => { epoch = String(unit === "seconds" ? Math.floor(Date.now() / 1000) : Date.now()); i1.value = epoch; r1(); })), i1, o1),
    h("div", { class: "panel" }, h("div", { class: "head" }, h("span", { class: "label" }, "Windows FileTime → date"), h("span", { class: "spacer" }),
      nowBtn(() => { ft = dateToFileTime(new Date()).toString(); i2.value = ft; r2(); })), i2,
      h("div", { class: "hint", style: "margin:6px 0" }, "100 ns intervals since 1601-01-01 UTC — lastLogonTimestamp, pwdLastSet, accountExpires."), o2),
    h("div", { class: "panel" }, h("span", { class: "label" }, "Date → Unix timestamp / FileTime"), i3, h("div", { class: "hint", style: "margin:6px 0" }, "Format: yyyy-mm-dd hh:mm:ss, interpreted in the time zone selected above."), o3),
    h("div", { class: "muted" }, "Click any result to copy it."));
  drawZone(); r1(); r2(); r3();
  return root;
}
