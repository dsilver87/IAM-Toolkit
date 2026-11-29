import { systemZone, isValidZone, nextInZone } from "./tz.js";
import { MONTH_NAMES, DOW_NAMES, fullSet, parseQuartzField, describeResolvedField, dayList, timePhrase, tokenToState } from "./cron.js";

// Unix cron day-of-week is 0-6 (0 = Sunday). 7 is also accepted as Sunday by most implementations.
// Keys are prefixed "u" for day fields so the Quartz-only L/W/# handling never applies.
export const UNIX_FIELDS = [
  { key: "min",   label: "Minutes",      min: 0, max: 59 },
  { key: "hour",  label: "Hours",        min: 0, max: 23 },
  { key: "udom",  label: "Day of month", min: 1, max: 31 },
  { key: "month", label: "Month",        min: 1, max: 12, names: MONTH_NAMES },
  { key: "udow",  label: "Day of week",  min: 0, max: 6,  names: DOW_NAMES },
];

export const UNIX_DEFAULT_STATE = {
  min:   { mode: "list", list: "0" },
  hour:  { mode: "list", list: "9" },
  udom:  { mode: "every" },
  month: { mode: "every" },
  udow:  { mode: "every" },
};

export const MACROS = {
  "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *",
};

const expandMacro = (s) => MACROS[s.trim().toLowerCase()] || s.trim();

// Replace day names with 0-6 numbers (used so builder output works in every cron).
export function unixDowNumeric(token) {
  return token.toUpperCase().replace(/SUN|MON|TUE|WED|THU|FRI|SAT/g, (n) => String(DOW_NAMES.indexOf(n)));
}

export function describeUnixCron(input, tz) {
  const str = expandMacro(input || "");
  const parts = str.split(/\s+/).filter(Boolean);
  if (parts.length !== 5) {
    const hint = parts.length === 6 || parts.length === 7 ? " That looks like a Quartz expression (it has seconds) — switch the format to Quartz or use Convert." : "";
    return { error: `Unix cron needs 5 fields: min hour day-of-month month day-of-week.${hint}` };
  }
  const parsed = {};
  for (let i = 0; i < 5; i++) {
    const spec = UNIX_FIELDS[i];
    const parseSpec = spec.key === "udow" ? { ...spec, max: 7 } : spec;
    const res = parseQuartzField(parts[i], parseSpec);
    if (res.error) return { error: `${spec.label}: ${res.error}` };
    if (spec.key === "udow" && res.set.has(7)) { res.set.delete(7); res.set.add(0); }
    parsed[spec.key] = res;
  }
  const domStar = parts[2].startsWith("*"), dowStar = parts[4].startsWith("*");
  const both = !domStar && !dowStar;
  const resolvedFields = UNIX_FIELDS.map((spec, i) => ({ key: spec.key, label: spec.label, ...describeResolvedField(spec, parsed[spec.key], parts[i]) }));

  const asc = (set) => [...set].sort((a, b) => a - b);
  const pretty = [];
  pretty.push(parsed.min.set.size === 60 && parsed.hour.set.size === 24 ? "every minute" : timePhrase([0], asc(parsed.min.set), asc(parsed.hour.set)));
  const domTxt = parsed.udom.set.size < 31 ? `day-of-month ${asc(parsed.udom.set).join(",")}` : null;
  const dowTxt = parsed.udow.set.size < 7 ? dayList(new Set(asc(parsed.udow.set).map((d) => d + 1))) : null;
  if (domTxt && dowTxt && both) pretty.push(`on ${domTxt} or on ${dowTxt}`);
  else if (domTxt) pretty.push(`on ${domTxt}`);
  else if (dowTxt) pretty.push(`on ${dowTxt}`);
  if (parsed.month.set.size < 12) pretty.push(`in ${asc(parsed.month.set).map((m) => MONTH_NAMES[m - 1]).join(",")}`);

  if (tz && tz !== systemZone() && isValidZone(tz)) {
    const match = (w) => {
      const domOk = parsed.udom.set.has(w.d), dowOk = parsed.udow.set.has(w.w);
      return parsed.min.set.has(w.mi) && parsed.hour.set.has(w.h) && parsed.month.set.has(w.mo) && (domStar || dowStar ? domOk && dowOk : domOk || dowOk);
    };
    return { pretty: pretty.join(", "), next: nextInZone(tz, match, [0], { skipFirstMinute: true }), approximate: false, resolvedFields, tz,
      note: both ? "Day-of-month and day-of-week are both restricted, so Unix cron runs when EITHER matches (not both)." : null };
  }

  const next = [];
  const cursor = new Date();
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);
  for (let guard = 0; next.length < 5 && guard < 60 * 24 * 366 * 2; guard++) {
    const domOk = parsed.udom.set.has(cursor.getDate()), dowOk = parsed.udow.set.has(cursor.getDay());
    const dayMatch = domStar || dowStar ? domOk && dowOk : domOk || dowOk;
    if (parsed.min.set.has(cursor.getMinutes()) && parsed.hour.set.has(cursor.getHours()) && parsed.month.set.has(cursor.getMonth() + 1) && dayMatch) next.push(new Date(cursor));
    cursor.setMinutes(cursor.getMinutes() + 1);
  }
  return {
    pretty: pretty.join(", "), next, approximate: false, resolvedFields,
    note: both ? "Day-of-month and day-of-week are both restricted, so Unix cron runs when EITHER matches (not both)." : null,
  };
}

// ---- conversion ----

const mapDow = (token, num) => token.split(",").map((part) => {
  const [range, step] = part.split("/");
  const conv = range === "*" ? "*" : range.split("-").map((p) => num(p.toUpperCase())).join("-");
  return step !== undefined ? `${conv}/${step}` : conv;
}).join(",");

const toQuartzDow = (t) => mapDow(t, (p) => (/^\d+$/.test(p) ? DOW_NAMES[Number(p) % 7] : p));
const toUnixDow = (t) => mapDow(t, (p) => (/^\d+$/.test(p) ? String(Number(p) - 1) : String(DOW_NAMES.indexOf(p))));

// "N/M" (start/step) -> "N-max/M", which Unix cron understands
const fixStart = (token, max) => token.split(",").map((p) => { const m = p.match(/^(\d+)\/(\d+)$/); return m ? `${m[1]}-${max}/${m[2]}` : p; }).join(",");

export function unixToQuartz(input) {
  const parts = expandMacro(input || "").split(/\s+/).filter(Boolean);
  if (parts.length !== 5) return { error: "Needs a 5-field Unix cron expression." };
  const [min, hour, dom, month, dow] = parts;
  const domStar = dom.startsWith("*"), dowStar = dow.startsWith("*");
  const mk = (d, w) => `0 ${min} ${hour} ${d} ${month} ${w}`;
  if (!domStar && !dowStar) {
    return {
      error: "Both day fields are set. Unix cron runs when either matches, which Quartz can't express. Use two Quartz schedules:",
      alternatives: [mk(dom, "?"), mk("?", toQuartzDow(dow))],
    };
  }
  if (domStar && dowStar) return { expr: mk("?", "*") };
  return { expr: domStar ? mk("?", toQuartzDow(dow)) : mk(dom, "?") };
}

export function quartzToUnix(input) {
  const parts = (input || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length < 6 || parts.length > 7) return { error: "Needs a 6 or 7 field Quartz expression." };
  const [sec, min, hour, dom, month, dow, year] = parts;
  if (sec !== "0") return { error: "Unix cron has no seconds field, so the seconds must be 0 to convert." };
  if (year !== undefined && year !== "*") return { error: "Unix cron has no year field, so the year must be * to convert." };
  if (/[LWC#]/i.test(dom) || /[L#]/i.test(dow)) return { error: "L, W and # modifiers aren't supported in Unix cron." };
  if (dom === "?" && dow === "?") return { error: "Only one of day-of-month / day-of-week can be ?." };
  if (dom !== "?" && dow !== "?") return { error: "Quartz needs ? in either day-of-month or day-of-week." };
  const d = dom === "?" ? "*" : fixStart(dom, 31);
  const w = dow === "?" ? "*" : fixStart(toUnixDow(dow), 6);
  return { expr: `${fixStart(min, 59)} ${fixStart(hour, 23)} ${d} ${fixStart(month, 12)} ${w}` };
}


// Unix expression (or @macro) -> builder field states, or { error }.
export function unixToBuilder(text) {
  const d = describeUnixCron(text || "");
  if (d.error) return { error: d.error };
  const parts = expandMacro(text).split(/\s+/);
  const states = {};
  UNIX_FIELDS.forEach((spec, i) => { states[spec.key] = tokenToState(spec, parts[i]); });
  return { states };
}
