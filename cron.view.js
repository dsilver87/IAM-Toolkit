import { createStatus } from "./status.js";
import { h } from "./builder.js";
import { tzState, loadTz, setZone, onTzChange, zonePicker } from "./tzsettings.js";
import { fmtInZoneDow, fmtInZone, zoneTag, systemZone } from "./lib/tz.js";
import { FIELDS, DOW_NAMES, daysToTokens, quartzToBuilder, DAYS_DEFAULTS, describeQuartzCron, tokenFromState, DEFAULT_BUILDER_STATE, listSelectedSet } from "./lib/cron.js";
import { UNIX_FIELDS, UNIX_DEFAULT_STATE, unixToBuilder, describeUnixCron, unixToQuartz, quartzToUnix, unixDowNumeric } from "./lib/unixcron.js";

const DIALECTS = {
  quartz: {
    label: "Quartz (Saviynt, Java)", fields: FIELDS, def: DEFAULT_BUILDER_STATE, describe: describeQuartzCron,
    head: "Quartz expression (seconds, minutes, hours, day of month, month, day of week, year)",
    hint: "Supports * , - / ? and L W #. Day-of-week: 1=SUN … 7=SAT.",
    fieldHint: "",
    chips: ["0 0 9 ? * *", "0 */15 8-18 ? * MON-FRI", "0 0 0 1 * ?", "0 30 2 ? * SUN"],
    convert: (e) => ({ to: "Unix", other: "unix", ...quartzToUnix(e) }),
  },
  unix: {
    label: "Unix crontab (5 fields)", fields: UNIX_FIELDS, def: UNIX_DEFAULT_STATE, describe: describeUnixCron,
    head: "Unix cron expression (min hour dom month dow)",
    hint: "Supports * , - / and names. Day-of-week: 0–6 (0=SUN, 7 also SUN). Macros: @hourly @daily @weekly @monthly @yearly. No seconds, year or ?.",
    fieldHint: "If both day fields are restricted, cron runs when either one matches.",
    chips: ["0 9 * * *", "*/15 8-18 * * 1-5", "0 0 1 * *", "30 2 * * 0"],
    convert: (e) => ({ to: "Quartz", other: "quartz", ...unixToQuartz(e) }),
  },
};
const LS = "cronDialect";

const sel = (opts, v, cb, cls = "") => h("select", { class: cls, onchange: (e) => cb(e.target.value) },
  opts.map(([val, l]) => { const o = h("option", { value: val }, l); if (val === v) o.selected = true; return o; }));
const grid = (options, selected, onToggle) =>
  h("div", { class: "tg" }, options.map((o) => h("button", { class: selected.has(o) ? "on" : "", onclick: () => onToggle(o) }, o)));

export function createCronView() {
  let dialect = "quartz";
  try { if (DIALECTS[localStorage.getItem(LS)]) dialect = localStorage.getItem(LS); } catch {}
  const states = { quartz: structuredClone(DEFAULT_BUILDER_STATE), unix: structuredClone(UNIX_DEFAULT_STATE) };
  let mode = "builder", manual = "";
  const D = () => DIALECTS[dialect];
  const loadEl = h("div", { class: "bad", style: "margin:-4px 0 8px" });
  // Parser -> GUI Builder: load the typed expression into the builder fields (stay in Parser if it isn't valid).
  function toBuilder() {
    if (mode === "builder") return;
    const r = dialect === "quartz" ? quartzToBuilder(manual) : unixToBuilder(manual);
    if (r.error) { loadEl.textContent = "Can't load this into the builder: " + r.error; return; }
    loadEl.replaceChildren();
    Object.assign(states[dialect], r.states);
    if (dialect === "quartz") Object.assign(dd, DAYS_DEFAULTS, r.days);
    mode = "builder"; draw();
  }
  const generated = () => D().fields.map((f) => { const t = tokenFromState(f, states[dialect][f.key]); return f.key === "udow" ? unixDowNumeric(t) : t; }).join(" ");
  function setDialect(d, text) {
    if (d === dialect) return;
    const prev = dialect; dialect = d;
    try { localStorage.setItem(LS, d); } catch {}
    if (text != null) { manual = text; mode = "text"; }
    else if (mode === "text") { const c = DIALECTS[prev].convert(manual); manual = c.expr || generated(); }
    draw();
  }
  const expr = () => (mode === "text" ? manual : generated());

  const root = h("div"), fmtEl = h("div", { class: "line grow", style: "margin:0;flex-wrap:nowrap" }), segEl = h("div", { class: "segmented" }), rowsEl = h("div", { class: "panel" }), outEl = h("div"), exprHolder = h("div"), convEl = h("div", { class: "panel" });

  function seg() {
    fmtEl.replaceChildren(h("span", { class: "k" }, "Format"), sel(Object.entries(DIALECTS).map(([k, d]) => [k, d.label]), dialect, (x) => setDialect(x), "grow"));
    segEl.replaceChildren(
      h("button", { class: (mode === "builder" ? "on" : ""), "aria-pressed": mode === "builder", onclick: toBuilder }, "GUI Builder"),
      h("button", { class: (mode === "text" ? "on" : ""), "aria-pressed": mode === "text", onclick: () => { manual = generated(); mode = "text"; draw(); } }, "Parser"));
  }

  function field(spec) {
    const st = states[dialect][spec.key];
    const set = (p, rerender = true) => { Object.assign(st, p); rerender ? drawRows() : drawOut(); };
    const modes = [["every", "Every (*)"], ...(spec.allowQuestion ? [["question", "Any (?)"]] : []), ["list", spec.names ? "Pick" : "Specific"], ["range", "Range"], ["step", "Step"], ["custom", "Custom"]];
    const toggle = (val) => { const s = listSelectedSet(st.list); s.has(val) ? s.delete(val) : s.add(val); set({ list: [...s].join(",") }); };
    let body = null;
    if (st.mode === "list" && spec.names) body = grid(spec.names, listSelectedSet(st.list), toggle);
    else if (st.mode === "list" && spec.key === "dom") body = grid(Array.from({ length: 31 }, (_, i) => String(i + 1)), listSelectedSet(st.list), toggle);
    else if (st.mode === "list") body = h("input", { class: "mono val grow", style: "min-width:90px", value: st.list ?? "", placeholder: `e.g. ${spec.min},${spec.min + 1}`, oninput: (e) => set({ list: e.target.value }, false) });
    else if (st.mode === "custom") body = h("input", { class: "mono val grow", style: "min-width:90px", value: st.text ?? "", placeholder: "e.g. 1-5,10-12", spellcheck: "false", oninput: (e) => set({ text: e.target.value }, false) });
    else if (st.mode === "range") body = h("div", { class: "line grow", style: "margin:0" },
      h("input", { type: "number", class: "val", style: "width:70px", value: st.rangeLo ?? spec.min, oninput: (e) => set({ rangeLo: e.target.value }, false) }), h("span", { class: "hint" }, "to"),
      h("input", { type: "number", class: "val", style: "width:70px", value: st.rangeHi ?? spec.max, oninput: (e) => set({ rangeHi: e.target.value }, false) }));
    else if (st.mode === "step") body = h("div", { class: "line grow", style: "margin:0" },
      h("input", { class: "mono val", style: "width:70px", value: st.stepBase ?? "*", placeholder: "* or start", oninput: (e) => set({ stepBase: e.target.value }, false) }), h("span", { class: "hint" }, "every"),
      h("input", { type: "number", class: "val", style: "width:70px", value: st.stepN ?? 1, oninput: (e) => set({ stepN: e.target.value }, false) }));
    const picker = body && body.classList.contains("tg");
    return h("div", { class: "frow" }, h("div", { class: "line fline" }, h("span", { class: "k" }, spec.label), sel(modes, st.mode, (v) => set({ mode: v })), picker ? null : body), picker ? body : null);
  }

  // Quartz: one "Days" control instead of separate day-of-month / day-of-week fields; the unused one becomes "?".
  const dd = { ...DAYS_DEFAULTS };
  const WD = DOW_NAMES.map((n, i) => [String(i + 1), n]);
  const DATE_STYLES = [["pick", "Pick dates"], ["range", "Range"], ["step", "Every N days"], ["L", "Last day (L)"], ["Ln", "N days before the end (L-n)"], ["LW", "Last weekday (LW)"], ["nW", "Weekday nearest a date (nW)"]];
  const WD_STYLES = [["pick", "Pick weekdays"], ["range", "Range"], ["nth", "Nth weekday of the month (#)"], ["last", "Last such weekday of the month (L)"]];
  function applyDays() {
    const t = daysToTokens(dd), dm = states.quartz.dom, dw = states.quartz.dow;
    dm.mode = "list"; dm.list = t.dom; dw.mode = "list"; dw.list = t.dow;
  }
  const num = (key, w = 64, min = 1, max = 31) => h("input", { type: "number", class: "val", min, max, style: `width:${w}px`, value: dd[key], oninput: (e) => { dd[key] = e.target.value; applyDays(); drawOut(); } });
  function daysBlock() {
    const redraw = () => { applyDays(); drawRows(); };
    const opts = [["every", "Every day"], ["dates", "On dates of the month"], ["weekdays", "On weekdays"], ["custom", "Custom"]];
    const rows = [h("div", { class: "line fline" }, h("span", { class: "k" }, "Days"),
      h("div", { class: "segmented" }, opts.map(([v, l]) => h("button", { class: dd.choice === v ? "on" : "", "aria-pressed": dd.choice === v, onclick: () => { dd.choice = v; redraw(); } }, l))))];
    const style = (list, key) => sel(list, dd[key], (v) => { dd[key] = v; redraw(); }, "wide");
    const toggle = (key, names) => (v) => { const x = listSelectedSet(dd[key]); x.has(v) ? x.delete(v) : x.add(v); dd[key] = names ? DOW_NAMES.filter((n) => x.has(n)).join(",") : [...x].sort((a, b) => a - b).join(","); redraw(); };
    let hint = "Runs every day. Quartz writes day of week as ? for you.";
    if (dd.choice === "dates") {
      const x = dd.dateStyle;
      const extra = x === "range" ? [num("lo"), h("span", { class: "hint" }, "to"), num("hi")]
        : x === "step" ? [h("span", { class: "hint" }, "from"), num("stepBase"), h("span", { class: "hint" }, "every"), num("stepN"), h("span", { class: "hint" }, "days")]
        : x === "Ln" ? [num("off", 64, 1, 30), h("span", { class: "hint" }, "days before the last day")]
        : x === "nW" ? [num("n"), h("span", { class: "hint" }, "(the weekday nearest that date, staying in the month)")] : [];
      rows.push(h("div", { class: "line fline" }, h("span", { class: "k" }), style(DATE_STYLES, "dateStyle"), ...extra));
      if (x === "pick") rows.push(grid(Array.from({ length: 31 }, (_, i) => String(i + 1)), listSelectedSet(dd.pickDates), toggle("pickDates", false)));
      hint = "Runs on these dates. Day of week is written as ? — Quartz allows only one of the two day fields.";
    } else if (dd.choice === "weekdays") {
      const x = dd.wdStyle;
      const wdSel = (key) => sel(WD, dd[key], (v) => { dd[key] = v; applyDays(); drawOut(); });
      const extra = x === "range" ? [wdSel("wlo"), h("span", { class: "hint" }, "to"), wdSel("whi")]
        : x === "nth" ? [sel([["1", "1st"], ["2", "2nd"], ["3", "3rd"], ["4", "4th"], ["5", "5th"]], dd.nth, (v) => { dd.nth = v; applyDays(); drawOut(); }), wdSel("wd")]
        : x === "last" ? [wdSel("wd")] : [];
      rows.push(h("div", { class: "line fline" }, h("span", { class: "k" }), style(WD_STYLES, "wdStyle"), ...extra));
      if (x === "pick") rows.push(grid(DOW_NAMES, listSelectedSet(dd.pickWd), toggle("pickWd", true)));
      hint = "Runs on these weekdays. Day of month is written as ? — Quartz allows only one of the two day fields.";
    }
    if (dd.choice === "custom") {
      const box = (key, label, ph) => h("div", { class: "line fline" }, h("span", { class: "k" }, label), h("input", { class: "mono val grow", value: dd[key], placeholder: ph, spellcheck: "false", oninput: (e) => { dd[key] = e.target.value; applyDays(); drawOut(); } }));
      rows.push(box("customDom", "Day of month", "e.g. 1-5,20  or  ?"), box("customDow", "Day of week", "e.g. MON-FRI  or  ?"));
      hint = "Type the two day fields yourself. Exactly one of them must be ? in Quartz.";
    }
    rows.push(h("div", { class: "hint", style: "margin-top:6px" }, hint));
    return h("div", { class: "frow" }, ...rows);
  }

  function drawRows() {
    if (dialect === "quartz") applyDays();
    rowsEl.style.display = mode === "builder" ? "" : "none";
    rowsEl.replaceChildren(h("div", { class: "label" }, "Field builder"), h("div", { class: "hint" }, D().fieldHint), ...D().fields.map((f) => (dialect === "quartz" ? (f.key === "dom" ? daysBlock() : f.key === "dow" ? null : field(f)) : field(f))).filter(Boolean));
    drawOut();
  }

  let redrawResult = null;
  loadTz(); onTzChange(() => redrawResult && redrawResult());
  function drawOut() {
    const e = expr(), r = describeCron(e);
    const input = h("input", { class: "mono val", style: "width:100%;margin-top:6px", value: e, readonly: mode === "builder", spellcheck: "false",
      oninput: (ev) => { manual = ev.target.value; loadEl.replaceChildren(); drawResult(); } });
    const resEl = h("div", { class: "panel" }); const resolvedEl = h("div", { class: "panel" });
    redrawResult = drawResult;
    function drawResult() {
      const r2 = describeCron(expr());
      resEl.replaceChildren(...resultNodes(r2).filter(Boolean));
      resolvedEl.style.display = r2.error ? "none" : "";
      drawConvert(r2);
      resolvedEl.replaceChildren(h("div", { class: "label" }, "Resolved values"),
        ...(r2.resolvedFields || []).map((f) => h("div", { class: "kv r" }, h("span", { class: "a" }, f.label), h("span", { class: "amber", style: "color:var(--acc-t)" }, f.token), h("span", { class: "b", style: "cursor:default" }, f.display))));
    }
    const exprPanel = h("div", { class: "panel" },
      h("div", { class: "head" }, h("span", { class: "label" }, D().head)),
      input,
      h("div", { class: "hint", style: "margin-top:6px" }, D().hint),
      mode === "text" ? h("div", { class: "chips" }, D().chips.map((x) => h("button", { onclick: () => { manual = x; input.value = x; drawResult(); } }, x))) : null);
    exprHolder.replaceChildren(exprPanel); outEl.replaceChildren(resEl, convEl, resolvedEl); drawResult();
  }
  function drawConvert(r2) {
    const c = D().convert(expr());
    convEl.style.display = r2.error ? "none" : "";
    const copy = (txt) => h("button", { class: "btn", onclick: (ev) => { navigator.clipboard.writeText(txt); ev.target.textContent = "Copied"; setTimeout(() => (ev.target.textContent = "Copy"), 900); } }, "Copy");
    const line = (txt) => h("div", { class: "line", style: "margin-top:6px" }, h("input", { class: "mono val grow", value: txt, readonly: true, spellcheck: "false" }), copy(txt),
      h("button", { class: "btn", onclick: () => setDialect(c.other, txt) }, "Open"));
    convEl.replaceChildren(h("div", { class: "label" }, "Convert to " + c.to),
      ...(c.expr ? [line(c.expr)] : [h("div", { class: "hint", style: "margin-top:6px" }, c.error), ...(c.alternatives || []).map(line)]));
  }
  function describeCron(e) { try { return D().describe(e, tzState.zone); } catch (x) { return { error: x.message }; } }
  function resultNodes(r) {
    if (r.error) return [h("div", { class: "bad" }, "✕ " + r.error)];
    return [h("div", { class: "ok" }, "✓ Valid"), h("div", { style: "margin:8px 0" }, "Runs ", h("b", { style: "color:var(--acc-t)" }, r.pretty)),
      r.approximate ? h("div", { class: "warn" }, "⚠ Contains L/W/# modifiers — next-run times are approximate.") : null,
      r.note ? h("div", { class: "warn" }, "⚠ " + r.note) : null,
      h("div", { class: "line", style: "margin-top:8px" }, h("span", { class: "label" }, "Next 5 runs in"), zonePicker({ value: tzState.zone, onPick: setZone }).el),
      h("ul", { class: "runs" }, r.next.map((d) => { const t = d.getTime(), sel = tzState.zone;
        const others = [...new Set([systemZone(), ...tzState.pins, "UTC"])].filter((z) => z !== sel);
        return h("li", {}, fmtInZoneDow(t, sel), others.length ? h("div", { class: "alt" }, others.map((z) => { const x = fmtInZone(t, z), base = fmtInZone(t, sel).slice(0, 10), dd = Math.round((Date.parse(x.slice(0, 10)) - Date.parse(base)) / 864e5);
          return `${z === "UTC" ? "UTC" : z.split("/").pop().replace(/_/g, " ")} ${x.slice(11, 16)}${dd ? ` (${dd > 0 ? "+" : ""}${dd}d)` : ""}`; }).join("  ·  ")) : null); })),
      r.next.length ? h("div", { class: "hint" }, zoneTag(r.next[0].getTime(), tzState.zone) + " at the first run. Daylight saving is applied per run. Other zones: this computer, UTC and anything pinned in Time converter.") : null];
  }
  const status = createStatus();
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, status.el, h("span", { class: "spacer" }),
    h("button", { class: "btn primary", title: "Copy the cron expression", onclick: () => { navigator.clipboard.writeText(expr()); status.show("✓ Copied", { kind: "neu", ttl: 2000 }); } }, "Copy"));
  const top = h("div", { class: "line croncfg" }, fmtEl, segEl); root.append(top, loadEl, exprHolder, rowsEl, outEl);
  seg();
  const origDraw = drawRows; // keep seg in sync on mode change
  function draw() { seg(); origDraw(); }
  draw();
  return root;
}
