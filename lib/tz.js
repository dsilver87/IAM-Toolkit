// Timezone helpers built on Intl (every IANA zone Edge/Chrome knows). No dependencies.
const FALLBACK = ["UTC", "Australia/Brisbane", "Australia/Sydney", "Australia/Melbourne", "Australia/Adelaide", "Australia/Perth", "Australia/Darwin", "Pacific/Auckland",
  "Asia/Singapore", "Asia/Tokyo", "Asia/Kolkata", "Asia/Dubai", "Europe/London", "Europe/Dublin", "Europe/Paris", "Europe/Berlin", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles"];

export const systemZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };
export const allZones = () => { try { const z = Intl.supportedValuesOf("timeZone"); return z.includes("UTC") ? z : ["UTC", ...z]; } catch { return FALLBACK; } };
export const isValidZone = (tz) => { try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return typeof tz === "string" && tz !== ""; } catch { return false; } };

const cache = new Map();
const dtf = (tz, key, opts) => { const k = tz + "|" + key; if (!cache.has(k)) cache.set(k, new Intl.DateTimeFormat("en-US", { timeZone: tz, ...opts })); return cache.get(k); };
const PARTS = { hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" };
const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

// Wall-clock fields of an instant in a zone.
export function zoneParts(ms, tz) {
  const o = {};
  for (const p of dtf(tz, "parts", { ...PARTS, weekday: "short" }).formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, w: WD[o.weekday] };
}
// How far ahead of UTC the zone's wall clock is at that instant (ms).
export function offsetMs(ms, tz) {
  const p = zoneParts(ms, tz);
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}
export function offsetLabel(ms, tz) {
  const m = Math.round(offsetMs(ms, tz) / 60000), a = Math.abs(m);
  return `UTC${m < 0 ? "-" : "+"}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}
// Short name such as AEST (en-AU knows Australian names); falls back to the offset when the browser only has "GMT+10".
export function zoneAbbr(ms, tz) {
  try {
    const n = dtf(tz, "abbr", { timeZoneName: "short" }).formatToParts(new Date(ms)).find((x) => x.type === "timeZoneName")?.value || "";
    const au = new Intl.DateTimeFormat("en-AU", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date(ms)).find((x) => x.type === "timeZoneName")?.value || n;
    return /^(GMT|UTC)[+-]/.test(au) ? "" : au;
  } catch { return ""; }
}
const p2 = (n) => String(n).padStart(2, "0");
export function fmtInZone(ms, tz) { const p = zoneParts(ms, tz); return `${p.y}-${p2(p.mo)}-${p2(p.d)} ${p2(p.h)}:${p2(p.mi)}:${p2(p.s)}`; }
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const fmtInZoneDow = (ms, tz) => `${DOW[zoneParts(ms, tz).w]} ${fmtInZone(ms, tz)}`;
// "AEST, UTC+10:00" (or just the offset)
export function zoneTag(ms, tz) { const a = zoneAbbr(ms, tz); return a ? `${a}, ${offsetLabel(ms, tz)}` : offsetLabel(ms, tz); }

// A wall-clock time in a zone -> the instant. status: ok | gap (the time doesn't exist: clocks jumped over it) | ambiguous (it happens twice).
export function zonedToInstant(y, mo, d, h, mi, s, tz) {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const offs = new Set([offsetMs(guess - 864e5, tz), offsetMs(guess + 864e5, tz)]);
  const valid = [...offs].map((o) => guess - o).filter((inst) => guess - offsetMs(inst, tz) === inst).sort((a, b) => a - b);
  if (valid.length === 1) return { ms: valid[0], status: "ok" };
  if (valid.length > 1) return { ms: valid[0], alt: valid[valid.length - 1], status: "ambiguous" };
  return { ms: guess - Math.min(...offs), status: "gap" };
}
// "yyyy-mm-dd[ hh:mm[:ss]]" read as a time in the zone.
export function parseInZone(text, tz) {
  const m = String(text).trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) return { error: "Use yyyy-mm-dd hh:mm:ss" };
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4] ?? 0, m[5] ?? 0, m[6] ?? 0].map(Number);
  if (mo < 1 || mo > 12 || d < 1 || h > 23 || mi > 59 || s > 59 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) return { error: "Not a valid date." };
  return zonedToInstant(y, mo, d, h, mi, s, tz);
}

// Next `count` runs of a cron schedule evaluated in a zone. matchMinute(wall) says whether a minute matches;
// wall = { y, mo (1-12), d, h, mi, w (0=Sun), date() } where date() is a plain calendar Date for L/W/# helpers.
export function nextInZone(tz, matchMinute, seconds = [0], { count = 5, skipFirstMinute = false, limitMinutes = 60 * 24 * 366 * 2 } = {}) {
  const now = Date.now(), startSec = new Date(now).getUTCSeconds(), out = [];
  let t = Math.floor(now / 60000) * 60000, off = offsetMs(t, tz), first = true;
  const wallAt = (ms, o) => { const x = new Date(ms + o); const y = x.getUTCFullYear(), mo = x.getUTCMonth() + 1, d = x.getUTCDate();
    return { y, mo, d, h: x.getUTCHours(), mi: x.getUTCMinutes(), w: x.getUTCDay(), date: () => new Date(y, mo - 1, d) }; };
  for (let g = 0; out.length < count && g < limitMinutes; g++, t += 60000) {
    if (g % 15 === 0) off = offsetMs(t, tz);
    if (!(skipFirstMinute && first) && matchMinute(wallAt(t, off))) {
      const real = offsetMs(t, tz);                                   // re-check at the exact minute (clocks may change mid-window)
      if (real === off || matchMinute(wallAt(t, real))) {
        off = real;
        for (const s of seconds) { if (first && s <= startSec) continue; out.push(new Date(t + s * 1000)); if (out.length >= count) break; }
      } else off = real;
    }
    first = false;
  }
  return out;
}
