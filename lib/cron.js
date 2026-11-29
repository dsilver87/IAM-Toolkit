import { systemZone, isValidZone, nextInZone } from "./tz.js";
export const MONTH_NAMES = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
export const DOW_NAMES = ["SUN","MON","TUE","WED","THU","FRI","SAT"]; // Quartz: 1=SUN..7=SAT

export const FIELDS = [
  { key: "sec",   label: "Seconds",      min: 0,   max: 59 },
  { key: "min",   label: "Minutes",      min: 0,   max: 59 },
  { key: "hour",  label: "Hours",        min: 0,   max: 23 },
  { key: "dom",   label: "Day of month", min: 1,   max: 31, allowQuestion: true },
  { key: "month", label: "Month",        min: 1,   max: 12, names: MONTH_NAMES },
  { key: "dow",   label: "Day of week",  min: 1,   max: 7,  names: DOW_NAMES, allowQuestion: true },
  { key: "year",  label: "Year",         min: 1970, max: 2099, optional: true },
];

const lastDayOf = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
const isWeekend = (y, m, day) => { const w = new Date(y, m, day).getDay(); return w === 0 || w === 6; };
const ordinal = (n) => n + (["th","st","nd","rd"][(n % 100 >> 3) ^ 1 && n % 10 < 4 ? n % 10 : 0]);

// Day-of-month modifiers: L, L-n, LW, nW. Returns { match(date), text } or null.
export function specialDom(tokenRaw) {
  const t = tokenRaw.toUpperCase();
  let m;
  if (t === "L") return { match: (d) => d.getDate() === lastDayOf(d), text: "the last day of the month" };
  if ((m = t.match(/^L-(\d+)$/))) { const n = +m[1]; return n >= 1 && n <= 30 ? { match: (d) => d.getDate() === lastDayOf(d) - n, text: `${n} day${n === 1 ? "" : "s"} before the end of the month` } : null; }
  if (t === "LW") return { match: (d) => {
    let day = lastDayOf(d);
    while (isWeekend(d.getFullYear(), d.getMonth(), day)) day--;
    return d.getDate() === day;
  }, text: "the last weekday of the month" };
  if ((m = t.match(/^(\d+)W$/))) {
    const n = +m[1]; if (n < 1 || n > 31) return null;
    return { match: (d) => {
      const last = lastDayOf(d), y = d.getFullYear(), mo = d.getMonth();
      if (n > last) return false;
      const w = new Date(y, mo, n).getDay();
      let target = n;
      if (w === 6) target = n > 1 ? n - 1 : n + 2;
      else if (w === 0) target = n + 1 <= last ? n + 1 : n - 2;
      return d.getDate() === target;
    }, text: `the weekday nearest the ${ordinal(n)}` };
  }
  return null;
}

// Day-of-week modifiers: dL (last such weekday), d#n (nth such weekday), bare L (Saturday). Quartz numbering 1=SUN..7=SAT.
export function specialDow(tokenRaw) {
  let t = tokenRaw.toUpperCase();
  DOW_NAMES.forEach((n, i) => { t = t.replace(new RegExp(n, "g"), String(i + 1)); });
  const days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  let m;
  if (t === "L") return { match: (d) => d.getDay() === 6, text: "Saturday" };
  if ((m = t.match(/^([1-7])L$/))) { const w = +m[1] - 1; return { match: (d) => d.getDay() === w && d.getDate() + 7 > lastDayOf(d), text: `the last ${days[w]} of the month` }; }
  if ((m = t.match(/^([1-7])#([1-5])$/))) { const w = +m[1] - 1, n = +m[2]; return { match: (d) => d.getDay() === w && Math.ceil(d.getDate() / 7) === n, text: `the ${ordinal(n)} ${days[w]} of the month` }; }
  return null;
}

export function fullSet(spec) {
  const s = new Set();
  for (let v = spec.min; v <= spec.max; v++) s.add(v);
  return s;
}

export function parseQuartzField(exprRaw, spec) {
  const expr = (exprRaw ?? "").trim();
  if (expr === "" && spec.optional) return { set: fullSet(spec), question: false };
  if (expr === "*" || expr === "") return { set: fullSet(spec), question: false };
  if (expr === "?") {
    if (!spec.allowQuestion) return { error: `'?' is not allowed in ${spec.label}` };
    return { set: fullSet(spec), question: true };
  }
  if ((spec.key === "dom" && /[LW]/i.test(expr)) || (spec.key === "dow" && /[L#]/i.test(expr))) {
    const sp = spec.key === "dom" ? specialDom(expr) : specialDow(expr);
    if (!sp) return { error: `Unsupported or invalid modifier "${expr}" in ${spec.label}` };
    return { set: fullSet(spec), question: false, special: expr.toUpperCase(), specialMatch: sp.match, specialText: sp.text };
  }
  let normalized = expr.toUpperCase();
  if (spec.names) {
    spec.names.forEach((name, idx) => {
      const val = spec.min + idx;
      normalized = normalized.replace(new RegExp(name, "g"), String(val));
    });
  }
  const set = new Set();
  for (const part of normalized.split(",")) {
    const m = part.match(/^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/);
    if (!m) return { error: `Invalid token "${part}" in ${spec.label}` };
    let [, range, step] = m;
    step = step ? parseInt(step, 10) : 1;
    let lo = spec.min, hi = spec.max;
    if (range !== "*") {
      if (range.includes("-")) [lo, hi] = range.split("-").map(Number);
      else lo = hi = parseInt(range, 10);
    }
    if (lo < spec.min || hi > spec.max || lo > hi) return { error: `Value out of range in ${spec.label}: "${part}"` };
    for (let v = lo; v <= hi; v += step) set.add(v);
  }
  return { set, question: false };
}

export function describeResolvedField(spec, res, rawToken) {
  if (res.question) return { token: rawToken, display: "any (constrained by the other day field)" };
  if (res.special) return { token: rawToken, display: res.specialText };
  const fullSize = spec.max - spec.min + 1;
  const sorted = [...res.set].sort((a, b) => a - b);
  const toLabel = (v) => (spec.names ? spec.names[v - spec.min] : v);
  if (res.set.size === fullSize) {
    return { token: rawToken, display: `every value (${spec.min}–${spec.max})` };
  }
  const labels = sorted.map(toLabel);
  if (labels.length > 20) {
    return { token: rawToken, display: `${labels.slice(0, 20).join(", ")}, … (+${labels.length - 20} more)` };
  }
  return { token: rawToken, display: labels.join(", ") };
}

const p2 = (n) => String(n).padStart(2, "0");
const FULL_DAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];

// d: Quartz day numbers (1=SUN..7=SAT)
export function dayList(set) {
  const d = [...set].sort((x, y) => x - y);
  if (d.length >= 3 && d.every((v, i) => i === 0 || v === d[i - 1] + 1)) return `${FULL_DAYS[d[0] - 1]} to ${FULL_DAYS[d[d.length - 1] - 1]}`;
  return d.map((v) => FULL_DAYS[v - 1]).join(", ");
}

// Compact a sorted number list: runs of 3+ become a-b, an even progression becomes a-b/step.
export function rng(a) {
  if (a.length >= 4) {
    const st = a[1] - a[0];
    if (st > 1 && a.every((v, i) => i === 0 || v - a[i - 1] === st)) return `${a[0]}-${a[a.length - 1]}/${st}`;
  }
  const o = [];
  for (let i = 0; i < a.length;) {
    let j = i;
    while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++;
    o.push(j - i >= 2 ? `${a[i]}-${a[j]}` : a.slice(i, j + 1).join(", "));
    i = j + 1;
  }
  return o.join(", ");
}

// ss/mm/hh: sorted arrays of allowed values
export function timePhrase(ss, mm, hh) {
  if (ss.length * mm.length * hh.length <= 8) {
    const secs = !(ss.length === 1 && ss[0] === 0);
    const times = [];
    hh.forEach((h) => mm.forEach((m) => ss.forEach((s) => times.push(`${p2(h)}:${p2(m)}` + (secs ? `:${p2(s)}` : "")))));
    return `at ${times.join(", ")}`;
  }
  const secPart = ss.length === 1 && ss[0] === 0 ? "" : `second ${rng(ss)}, `;
  const hourPart = hh.length === 24 ? "every hour" : `hour ${rng(hh)}`;
  if (mm.length === 60 && hh.length === 24) return `${secPart ? "at " + secPart.replace(/, $/, "") + " of " : ""}every minute`;
  return `at ${secPart}minute ${rng(mm)}, ${hourPart}`;
}

export function describeQuartzCron(cronStr, tz) {
  const parts = cronStr.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 6 || parts.length > 7) {
    return { error: "Quartz cron needs 6 or 7 fields: sec min hour day-of-month month day-of-week [year]" };
  }
  const values = parts.length === 6 ? [...parts, "*"] : parts;
  const parsed = {};
  for (let i = 0; i < 7; i++) {
    const spec = FIELDS[i];
    const res = parseQuartzField(values[i], spec);
    if (res.error) return { error: `${spec.label}: ${res.error}` };
    parsed[spec.key] = res;
  }
  if (!parsed.dom.question && !parsed.dow.question) {
    return { error: "Quartz requires '?' in either Day-of-month or Day-of-week (not both restricted)" };
  }
  if (parsed.dom.question && parsed.dow.question) {
    return { error: "Only one of Day-of-month / Day-of-week can be '?'" };
  }

  const approximate = false;
  const resolvedFields = FIELDS.map((spec, i) => ({
    key: spec.key,
    label: spec.label,
    ...describeResolvedField(spec, parsed[spec.key], values[i]),
  }));

  const pretty = [];
  if (parsed.sec.set.size === 60 && parsed.min.set.size === 60 && parsed.hour.set.size === 24) {
    pretty.push("every second");
  } else {
    const asc = (set) => [...set].sort((x, y) => x - y);
    pretty.push(timePhrase(asc(parsed.sec.set), asc(parsed.min.set), asc(parsed.hour.set)));
  }
  if (parsed.dom.special) pretty.push(`on ${parsed.dom.specialText}`);
  else if (!parsed.dom.question && parsed.dom.set.size < 31) pretty.push(`on day-of-month ${[...parsed.dom.set].sort((a,b)=>a-b).join(",")}`);
  if (parsed.month.set.size < 12) pretty.push(`in ${[...parsed.month.set].sort((a,b)=>a-b).map(m=>MONTH_NAMES[m-1]).join(",")}`);
  if (parsed.dow.special) pretty.push(`on ${parsed.dow.specialText}`);
  else if (!parsed.dow.question && parsed.dow.set.size < 7) pretty.push(`on ${dayList(parsed.dow.set)}`);
  if (parsed.year.set.size < (2099 - 1970 + 1)) pretty.push(`in year(s) ${[...parsed.year.set].sort((a,b)=>a-b).join(",")}`);

  if (tz && tz !== systemZone() && isValidZone(tz)) {
    const dayOk = (w) => {
      const domOk = parsed.dom.question ? true : parsed.dom.special ? parsed.dom.specialMatch(w.date()) : parsed.dom.set.has(w.d);
      const dowOk = parsed.dow.question ? true : parsed.dow.special ? parsed.dow.specialMatch(w.date()) : parsed.dow.set.has(w.w + 1);
      return parsed.dom.question ? dowOk : domOk;
    };
    const match = (w) => parsed.min.set.has(w.mi) && parsed.hour.set.has(w.h) && parsed.month.set.has(w.mo) && dayOk(w) && parsed.year.set.has(w.y);
    return { pretty: pretty.join(", "), next: nextInZone(tz, match, [...parsed.sec.set].sort((a, b) => a - b)), approximate, resolvedFields, tz };
  }

  const next = [];
  const now = new Date();
  let cursor = new Date(now);
  cursor.setMilliseconds(0);
  cursor.setSeconds(0);
  let guardMinutes = 0;
  const startSecond = now.getSeconds();
  let firstMinute = true;

  while (next.length < 5 && guardMinutes < 60 * 24 * 366 * 2) {
    guardMinutes++;
    const h = cursor.getHours(), d = cursor.getDate(), mo = cursor.getMonth() + 1,
      w = cursor.getDay(), yr = cursor.getFullYear();

    const domOk = parsed.dom.question ? true : parsed.dom.special ? parsed.dom.specialMatch(cursor) : parsed.dom.set.has(d);
    const dowOk = parsed.dow.question ? true : parsed.dow.special ? parsed.dow.specialMatch(cursor) : parsed.dow.set.has(w + 1);
    const dayMatch = parsed.dom.question ? dowOk : domOk;

    if (parsed.min.set.has(cursor.getMinutes()) && parsed.hour.set.has(h) && parsed.month.set.has(mo) && dayMatch && parsed.year.set.has(yr)) {
      const secs = [...parsed.sec.set].sort((a, b) => a - b);
      for (const s of secs) {
        if (firstMinute && s <= startSecond) continue;
        next.push(new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate(), cursor.getHours(), cursor.getMinutes(), s));
        if (next.length >= 5) break;
      }
    }
    firstMinute = false;
    cursor.setMinutes(cursor.getMinutes() + 1);
    cursor.setSeconds(0);
  }

  return { pretty: pretty.join(", "), next, approximate, resolvedFields };
}

export function tokenFromState(spec, st) {
  switch (st.mode) {
    case "every": return "*";
    case "question": return "?";
    case "list": {
      const v = (st.list || "").trim();
      return v ? v.split(",").map((s) => s.trim()).filter(Boolean).join(",") : "*";
    }
    case "range": return `${st.rangeLo ?? spec.min}-${st.rangeHi ?? spec.max}`;
    case "step": return `${st.stepBase || "*"}/${st.stepN || 1}`;
    case "custom": return (st.text || "").trim().replace(/\s+/g, "") || "*";
    default: return "*";
  }
}

export const DEFAULT_BUILDER_STATE = {
  sec:   { mode: "list", list: "0" },
  min:   { mode: "list", list: "0" },
  hour:  { mode: "list", list: "9" },
  dom:   { mode: "question" },
  month: { mode: "every" },
  dow:   { mode: "every" },
  year:  { mode: "every" },
};

export function listSelectedSet(list) {
  return new Set((list || "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean));
}



export const DAYS_DEFAULTS = { choice: "every", dateStyle: "pick", wdStyle: "pick", pickDates: "", pickWd: "MON,TUE,WED,THU,FRI", n: "15", off: "1", wd: "6", nth: "2", lo: "1", hi: "15", wlo: "2", whi: "6", stepBase: "1", stepN: "2", customDom: "", customDow: "" };

// The Quartz "Days" control: turn its choices into the day-of-month and day-of-week tokens. The unused field is always "?".
export function daysToTokens(d) {
  const n = (v, fallback) => { const x = String(v ?? "").trim(); return x === "" ? String(fallback) : x; };
  if (d.choice === "custom") return { dom: n(d.customDom, "?"), dow: n(d.customDow, "*") };
  if (d.choice === "dates") {
    let dom;
    switch (d.dateStyle) {
      case "range": dom = `${n(d.lo, 1)}-${n(d.hi, 31)}`; break;
      case "step": dom = `${n(d.stepBase, 1)}/${n(d.stepN, 1)}`; break;
      case "L": dom = "L"; break;
      case "Ln": dom = `L-${n(d.off, 1)}`; break;
      case "LW": dom = "LW"; break;
      case "nW": dom = `${n(d.n, 1)}W`; break;
      default: dom = (d.pickDates || "").split(",").map((x) => x.trim()).filter(Boolean).join(",") || "*";
    }
    return { dom, dow: "?" };
  }
  if (d.choice === "weekdays") {
    let dow;
    switch (d.wdStyle) {
      case "range": dow = `${n(d.wlo, 1)}-${n(d.whi, 7)}`; break;
      case "nth": dow = `${n(d.wd, 2)}#${n(d.nth, 1)}`; break;
      case "last": dow = `${n(d.wd, 2)}L`; break;
      default: dow = (d.pickWd || "").split(",").map((x) => x.trim()).filter(Boolean).join(",") || "*";
    }
    return { dom: "?", dow };
  }
  return { dom: "*", dow: "?" };
}


// ---- load an existing expression back into the builder ----
// One token -> the simplest builder state that writes it back (same schedule; names/numbers may be normalised).
export function tokenToState(spec, token) {
  const t = String(token ?? "").trim();
  if (t === "*" || t === "") return { mode: "every" };
  if (t === "?" && spec.allowQuestion) return { mode: "question" };
  let m;
  if ((m = t.match(/^(\d+)-(\d+)$/))) return { mode: "range", rangeLo: m[1], rangeHi: m[2] };
  if ((m = t.match(/^(\*|\d+)\/(\d+)$/))) return { mode: "step", stepBase: m[1], stepN: m[2] };
  const items = t.split(",").map((s) => s.trim());
  if (spec.names) {
    const up = items.map((s) => s.toUpperCase());
    if (up.every((x) => spec.names.includes(x))) return { mode: "list", list: up.join(",") };
    if (items.every((x) => /^\d+$/.test(x) && +x - spec.min >= 0 && +x - spec.min < spec.names.length)) return { mode: "list", list: items.map((x) => spec.names[+x - spec.min]).join(",") };
    return { mode: "custom", text: t };
  }
  if (items.every((x) => /^\d+$/.test(x))) return { mode: "list", list: items.join(",") };
  return { mode: "custom", text: t };
}

const wdNum = (x) => (/^[1-7]$/.test(x) ? x : String(DOW_NAMES.indexOf(String(x).toUpperCase()) + 1));
const wdName = (x) => (/^[1-7]$/.test(x) ? DOW_NAMES[+x - 1] : String(x).toUpperCase());
const WD = "(?:[1-7]|SUN|MON|TUE|WED|THU|FRI|SAT)";

// Day-of-month + day-of-week tokens -> the Days control's settings (or Custom when they don't fit it).
export function tokensToDays(domRaw, dowRaw) {
  const dom = String(domRaw ?? "").trim().toUpperCase(), dow = String(dowRaw ?? "").trim().toUpperCase();
  const custom = { choice: "custom", customDom: String(domRaw ?? "").trim(), customDow: String(dowRaw ?? "").trim() };
  let m;
  if ((dom === "*" && dow === "?") || (dom === "?" && dow === "*")) return { choice: "every" };
  if (dow === "?") {
    if (/^\d+(,\d+)*$/.test(dom) && dom.split(",").every((x) => +x >= 1 && +x <= 31)) return { choice: "dates", dateStyle: "pick", pickDates: dom.split(",").map(Number).sort((a, b) => a - b).filter((v, i, a) => a.indexOf(v) === i).join(",") };
    if ((m = dom.match(/^(\d+)-(\d+)$/))) return { choice: "dates", dateStyle: "range", lo: m[1], hi: m[2] };
    if ((m = dom.match(/^(\*|\d+)\/(\d+)$/))) return { choice: "dates", dateStyle: "step", stepBase: m[1] === "*" ? "1" : m[1], stepN: m[2] };
    if (dom === "L") return { choice: "dates", dateStyle: "L" };
    if (dom === "LW") return { choice: "dates", dateStyle: "LW" };
    if ((m = dom.match(/^L-(\d+)$/))) return { choice: "dates", dateStyle: "Ln", off: m[1] };
    if ((m = dom.match(/^(\d+)W$/))) return { choice: "dates", dateStyle: "nW", n: m[1] };
    return custom;
  }
  if (dom === "?") {
    if (new RegExp(`^${WD}(,${WD})*$`).test(dow)) { const s = new Set(dow.split(",").map(wdName)); return { choice: "weekdays", wdStyle: "pick", pickWd: DOW_NAMES.filter((n) => s.has(n)).join(",") }; }
    if ((m = dow.match(new RegExp(`^(${WD})-(${WD})$`)))) return { choice: "weekdays", wdStyle: "range", wlo: wdNum(m[1]), whi: wdNum(m[2]) };
    if ((m = dow.match(new RegExp(`^(${WD})#([1-5])$`)))) return { choice: "weekdays", wdStyle: "nth", wd: wdNum(m[1]), nth: m[2] };
    if ((m = dow.match(new RegExp(`^(${WD})L$`)))) return { choice: "weekdays", wdStyle: "last", wd: wdNum(m[1]) };
    return custom;
  }
  return custom;
}

// Quartz expression -> { states, days } for the builder, or { error }.
export function quartzToBuilder(text) {
  const d = describeQuartzCron(text || "");
  if (d.error) return { error: d.error };
  const p = text.trim().split(/\s+/); if (p.length === 6) p.push("*");
  const states = {};
  FIELDS.forEach((spec, i) => { if (spec.key !== "dom" && spec.key !== "dow") states[spec.key] = tokenToState(spec, p[i]); });
  return { states, days: tokensToDays(p[3], p[5]) };
}
