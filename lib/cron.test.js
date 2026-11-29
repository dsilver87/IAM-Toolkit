import { describe, it, expect } from "vitest";
import { describeQuartzCron } from "./cron.js";

describe("describeQuartzCron", () => {
  it("requires ? in either day-of-month or day-of-week", () => {
    const result = describeQuartzCron("0 0 9 * * *");
    expect(result.error).toBeTruthy();
    expect(result.error).toMatch(/requires '\?'/);
  });

  it("rejects ? in both day-of-month and day-of-week", () => {
    const result = describeQuartzCron("0 0 9 ? * ?");
    expect(result.error).toBeTruthy();
    expect(result.error).toMatch(/Only one of/);
  });

  it("accepts a valid daily expression", () => {
    const result = describeQuartzCron("0 0 9 ? * *");
    expect(result.error).toBeUndefined();
    expect(result.next).toHaveLength(5);
  });

  it("resolves step/range/name tokens to their expanded values", () => {
    const result = describeQuartzCron("0 */15 8-18 ? * MON-FRI");
    const byKey = Object.fromEntries(result.resolvedFields.map((f) => [f.key, f]));
    expect(byKey.min.display).toBe("0, 15, 30, 45");
    expect(byKey.hour.display).toBe("8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18");
    expect(byKey.dow.display).toBe("MON, TUE, WED, THU, FRI");
    expect(byKey.dom.display).toMatch(/any/);
  });

  it("shows a full-range field as 'every value' rather than enumerating it", () => {
    const result = describeQuartzCron("0 0 9 ? * *");
    const byKey = Object.fromEntries(result.resolvedFields.map((f) => [f.key, f]));
    expect(byKey.month.display).toBe("every value (1–12)");
  });

  it("accepts 6-field expressions by defaulting year to *", () => {
    const result = describeQuartzCron("0 0 9 ? * MON-FRI");
    expect(result.error).toBeUndefined();
  });

  it("rejects the wrong number of fields", () => {
    const result = describeQuartzCron("0 0 9 ?");
    expect(result.error).toBeTruthy();
  });
});

import { DEFAULT_BUILDER_STATE as _D, tokenFromState as _T, FIELDS as _F } from "./cron.js";
import { describe as _d, it as _i, expect as _e } from "vitest";
_d("builder default", () => { _i("is daily 09:00", () => { _e(_F.map((f) => _T(f, _D[f.key])).join(" ")).toBe("0 0 9 ? * * *"); }); });

import { specialDom, specialDow, describeQuartzCron as _dq } from "./cron.js";
const D = (y, m, d) => new Date(y, m - 1, d);
describe("L / W / # modifiers", () => {
  it("L and L-n", () => {
    expect(specialDom("L").match(D(2026, 2, 28))).toBe(true);
    expect(specialDom("L").match(D(2028, 2, 28))).toBe(false); // leap year
    expect(specialDom("L-3").match(D(2026, 11, 27))).toBe(true);
  });
  it("LW skips weekends", () => {
    expect(specialDom("LW").match(D(2025, 11, 28))).toBe(true);  // 30th is Sunday
    expect(specialDom("LW").match(D(2025, 11, 30))).toBe(false);
    expect(specialDom("LW").match(D(2026, 11, 30))).toBe(true);  // Monday
  });
  it("nW picks the nearest weekday without leaving the month", () => {
    expect(specialDom("15W").match(D(2025, 11, 14))).toBe(true);  // 15th is Saturday
    expect(specialDom("15W").match(D(2025, 11, 15))).toBe(false);
    expect(specialDom("15W").match(D(2025, 12, 15))).toBe(true);  // Monday
    expect(specialDom("1W").match(D(2025, 11, 3))).toBe(true);    // 1st is Saturday -> Monday 3rd
    expect(specialDom("1W").match(D(2025, 11, 1))).toBe(false);
    expect(specialDom("31W").match(D(2025, 8, 29))).toBe(true);   // 31st is Sunday -> Friday 29th? Aug 31 2025 is Sunday, month ends so go back
  });
  it("dL and d#n", () => {
    expect(specialDow("6L").match(D(2026, 11, 27))).toBe(true);   // last Friday
    expect(specialDow("FRIL").match(D(2026, 11, 20))).toBe(false);
    expect(specialDow("6#2").match(D(2026, 11, 13))).toBe(true);  // 2nd Friday
    expect(specialDow("6#2").match(D(2026, 11, 6))).toBe(false);
    expect(specialDow("MON#1").match(D(2026, 11, 2))).toBe(true);
    expect(specialDow("6#5").match(D(2026, 11, 27))).toBe(false); // no 5th Friday in Nov 2026
  });
  it("rejects invalid modifiers", () => {
    expect(specialDom("5L")).toBeNull();
    expect(specialDow("8#1")).toBeNull();
    expect(_dq("0 0 9 5L * ?").error).toMatch(/modifier/);
  });
  it("next runs honour the modifiers", () => {
    const last = _dq("0 0 9 L * ?");
    expect(last.next).toHaveLength(5);
    expect(last.next.every((d) => d.getDate() === new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())).toBe(true);
    expect(last.pretty).toBe("at 09:00, on the last day of the month");
    const second = _dq("0 0 9 ? * 6#2");
    expect(second.next.every((d) => d.getDay() === 5 && d.getDate() >= 8 && d.getDate() <= 14)).toBe(true);
    expect(second.approximate).toBe(false);
  });
});

import { daysToTokens } from "./cron.js";
describe("daysToTokens (Quartz Days control)", () => {
  const base = { choice: "every", dateStyle: "pick", wdStyle: "pick", pickDates: "1,15", pickWd: "MON,TUE", n: "15", off: "2", wd: "6", nth: "2", lo: "1", hi: "15", wlo: "2", whi: "6", stepBase: "1", stepN: "2" };
  const expr = (d) => { const t = daysToTokens({ ...base, ...d }); return `0 0 9 ${t.dom} * ${t.dow} *`; };
  const cases = [
    [{ choice: "every" }, "0 0 9 * * ? *"],
    [{ choice: "dates" }, "0 0 9 1,15 * ? *"],
    [{ choice: "dates", dateStyle: "range" }, "0 0 9 1-15 * ? *"],
    [{ choice: "dates", dateStyle: "step" }, "0 0 9 1/2 * ? *"],
    [{ choice: "dates", dateStyle: "L" }, "0 0 9 L * ? *"],
    [{ choice: "dates", dateStyle: "Ln" }, "0 0 9 L-2 * ? *"],
    [{ choice: "dates", dateStyle: "LW" }, "0 0 9 LW * ? *"],
    [{ choice: "dates", dateStyle: "nW" }, "0 0 9 15W * ? *"],
    [{ choice: "weekdays" }, "0 0 9 ? * MON,TUE *"],
    [{ choice: "weekdays", wdStyle: "range" }, "0 0 9 ? * 2-6 *"],
    [{ choice: "weekdays", wdStyle: "nth" }, "0 0 9 ? * 6#2 *"],
    [{ choice: "weekdays", wdStyle: "last" }, "0 0 9 ? * 6L *"],
  ];
  for (const [d, want] of cases) {
    it(`${JSON.stringify(d)} -> ${want}`, () => {
      expect(expr(d)).toBe(want);
      expect(describeQuartzCron(want).error).toBeUndefined(); // always a valid Quartz expression
    });
  }
  it("nothing ticked falls back to every date / weekday", () => {
    expect(daysToTokens({ ...base, choice: "dates", pickDates: "" })).toEqual({ dom: "*", dow: "?" });
    expect(daysToTokens({ ...base, choice: "weekdays", pickWd: "" })).toEqual({ dom: "?", dow: "*" });
  });
  it("exactly one of the two day fields is ?", () => {
    for (const [d] of cases) { const t = daysToTokens({ ...base, ...d }); expect([t.dom, t.dow].filter((x) => x === "?")).toHaveLength(1); }
  });
});

import { quartzToBuilder, tokenToState, tokensToDays, DAYS_DEFAULTS, FIELDS } from "./cron.js";
import { unixToBuilder, UNIX_FIELDS, unixDowNumeric } from "./unixcron.js";
describe("load an expression into the builder", () => {
  const regen = (text) => {
    const r = quartzToBuilder(text); if (r.error) return r;
    const t = daysToTokens({ ...DAYS_DEFAULTS, ...r.days });
    return FIELDS.map((f) => (f.key === "dom" ? t.dom : f.key === "dow" ? t.dow : _T(f, r.states[f.key]))).join(" ");
  };
  // Expressions the builder writes back exactly as pasted.
  const exact = [
    "0 0 9 * * ? *", "0 0 9 ? * MON,TUE,WED,THU,FRI *", "0 0 9 ? * 2-6 *", "0 0 9 ? * 6#2 *", "0 0 9 ? * 6L *",
    "0 0 9 1,15 * ? *", "0 0 9 1-15 * ? *", "0 0 9 1/2 * ? *", "0 0 9 L * ? *", "0 0 9 L-2 * ? *", "0 0 9 LW * ? *", "0 0 9 15W * ? *",
    "0 0/15 8-18 * * ? *", "0 0 9 * JAN,MAR,JUN ? *", "0 0 0,12 * * ? *", "0 */5 * * * ? *", "0 0 9 ? * MON *", "0 0 9 * * ? 2027",
  ];
  for (const e of exact) it(`round-trips ${e}`, () => { expect(regen(e)).toBe(e); expect(describeQuartzCron(regen(e)).error).toBeUndefined(); });

  it("same schedule when the form is normalised", () => {
    expect(regen("0 0 9 ? * * *")).toBe("0 0 9 * * ? *");                 // ? * -> * ?
    expect(regen("0 0 9 ? * MON-FRI *")).toBe("0 0 9 ? * 2-6 *");           // name range -> numbers
    expect(regen("0 0 9 ? * 2,3 *")).toBe("0 0 9 ? * MON,TUE *");           // numbers -> names
    expect(regen("0 0 9 * 1,3 ? *")).toBe("0 0 9 * JAN,MAR ? *");
    expect(regen("0 0 9 * * ?")).toBe("0 0 9 * * ? *");                      // optional year added
    expect(regen("0 0 9 */2 * ? *")).toBe("0 0 9 1/2 * ? *");
  });
  it("falls back to Custom for tokens the controls can't show, and still round-trips", () => {
    for (const e of ["0 0 9 1-5,20 * ? *", "0 0 9 ? * MON-FRI,SAT *", "0 0 9 * JAN-MAR,JUN ? *", "0 0 9 10-20/2 * ? *", "0 0 1-5,10 * * ? *"]) {
      expect(regen(e)).toBe(e.replace(/\?\s\*\s(\*)$/, "$&"));
    }
    expect(quartzToBuilder("0 0 9 1-5,20 * ? *").days.choice).toBe("custom");
    expect(quartzToBuilder("0 0 9 * JAN-MAR,JUN ? *").states.month).toEqual({ mode: "custom", text: "JAN-MAR,JUN" });
  });
  it("refuses invalid expressions", () => {
    expect(quartzToBuilder("0 0 9 * * *").error).toBeTruthy();   // neither day field is ?
    expect(quartzToBuilder("hello").error).toBeTruthy();
    expect(quartzToBuilder("").error).toBeTruthy();
  });
  it("tokenToState picks the simplest mode", () => {
    const hour = FIELDS[2], month = FIELDS[4];
    expect(tokenToState(hour, "*")).toEqual({ mode: "every" });
    expect(tokenToState(hour, "9")).toEqual({ mode: "list", list: "9" });
    expect(tokenToState(hour, "8-18")).toEqual({ mode: "range", rangeLo: "8", rangeHi: "18" });
    expect(tokenToState(hour, "*/4")).toEqual({ mode: "step", stepBase: "*", stepN: "4" });
    expect(tokenToState(month, "feb,mar")).toEqual({ mode: "list", list: "FEB,MAR" });
    expect(tokensToDays("?", "?")).toMatchObject({ choice: "custom" });
  });
  it("Custom days write the typed tokens", () => { expect(daysToTokens({ ...DAYS_DEFAULTS, choice: "custom", customDom: "1-5,20", customDow: "?" })).toEqual({ dom: "1-5,20", dow: "?" }); });

  const unixRegen = (text) => { const r = unixToBuilder(text); return r.error ? r : UNIX_FIELDS.map((f) => { const t = _T(f, r.states[f.key]); return f.key === "udow" ? unixDowNumeric(t) : t; }).join(" "); };
  it("loads Unix expressions and macros", () => {
    for (const e of ["0 9 * * *", "*/15 8-18 * * 1-5", "0 0 1 * *", "30 2 * * 0", "0 9 1,15 * *", "0 9 * JAN,JUN *", "0 9 1-5,20 * *"]) expect(unixRegen(e)).toBe(e);
    expect(unixRegen("@daily")).toBe("0 0 * * *");
    expect(unixRegen("0 9 * * MON-FRI")).toBe("0 9 * * 1-5");
    expect(unixToBuilder("0 9 * *").error).toBeTruthy();
    expect(unixToBuilder("0 0 9 * * ?").error).toMatch(/Quartz/);
  });
});

import { vi, afterEach } from "vitest";
import { fmtInZone } from "./tz.js";
import { describeUnixCron } from "./unixcron.js";
describe("cron next runs in a chosen timezone", () => {
  afterEach(() => vi.useRealTimers());
  it("Quartz 09:00 daily in Brisbane and in London", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 0, 15, 12, 0, 0)));
    const bne = describeQuartzCron("0 0 9 * * ? *", "Australia/Brisbane"), lon = describeQuartzCron("0 0 9 * * ? *", "Europe/London");
    expect(bne.next.map((d) => fmtInZone(d.getTime(), "Australia/Brisbane"))[0]).toBe("2026-01-16 09:00:00");
    expect(bne.next[0].toISOString()).toBe("2026-01-15T23:00:00.000Z"); expect(lon.next[0].toISOString()).toBe("2026-01-16T09:00:00.000Z");
    expect(bne.next).toHaveLength(5);
  });
  it("weekday and last-day modifiers are evaluated on the zone's calendar", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 0, 15, 12, 0, 0)));
    const fri = describeQuartzCron("0 0 9 ? * 6 *", "Australia/Brisbane");   // Fridays 09:00 Brisbane
    expect(fri.next.every((d) => fmtInZone(d.getTime(), "Australia/Brisbane").endsWith("09:00:00") && new Date(d.getTime() + 36e6).getUTCDay() === 5)).toBe(true);
    const last = describeQuartzCron("0 0 9 L * ? *", "Australia/Brisbane");
    expect(fmtInZone(last.next[0].getTime(), "Australia/Brisbane")).toBe("2026-01-31 09:00:00");
  });
  it("Unix cron in a zone, and the default path still works with no zone", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 0, 15, 12, 0, 0)));
    expect(describeUnixCron("0 9 * * *", "Australia/Brisbane").next[0].toISOString()).toBe("2026-01-15T23:00:00.000Z");
    expect(describeUnixCron("0 9 * * *").next).toHaveLength(5);
    expect(describeQuartzCron("0 0 9 * * ? *").next).toHaveLength(5);
  });
  it("ignores an invalid zone", () => { expect(describeQuartzCron("0 0 9 * * ? *", "Nope/Zone").next).toHaveLength(5); });
});
