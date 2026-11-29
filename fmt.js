const p = (n, l = 2) => String(n).padStart(l, "0");
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const fmtLocal = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
export const fmtLocalDow = (d) => `${DOW[d.getDay()]} ${fmtLocal(d)}`;
export const fmtUtc = (d) => `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} UTC`;
// Accepts "yyyy-mm-dd", "yyyy-mm-dd hh:mm[:ss]" or ISO; returns Date (Invalid Date if bad)
// (A bare date is appended with T00:00:00 because JS would otherwise read it as UTC.)
export const parseLocal = (s) => {
  let t = String(s).trim().replace(" ", "T");
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) t += "T00:00:00";
  return new Date(t);
};
