import { describe, it, expect, vi, afterEach } from "vitest";
import { allZones, isValidZone, systemZone, zoneParts, offsetMs, offsetLabel, zoneTag, fmtInZone, zonedToInstant, parseInZone, nextInZone } from "./tz.js";
afterEach(() => vi.useRealTimers());
const t = Date.UTC(2026, 0, 15, 12, 0, 0);   // 2026-01-15 12:00 UTC (southern summer)
describe("zones", () => {
  it("lists every zone and validates names", () => {
    const z = allZones(); expect(z.length).toBeGreaterThan(300); expect(z).toContain("Australia/Brisbane"); expect(z).toContain("UTC");
    expect(isValidZone("Australia/Brisbane")).toBe(true); expect(isValidZone("Mars/Base")).toBe(false); expect(isValidZone("")).toBe(false);
    expect(isValidZone(systemZone())).toBe(true);
  });
  it("offsets and labels, including daylight saving", () => {
    expect(offsetMs(t, "Australia/Brisbane")).toBe(10 * 36e5); expect(offsetLabel(t, "Australia/Brisbane")).toBe("UTC+10:00");
    expect(offsetLabel(t, "Australia/Sydney")).toBe("UTC+11:00");                       // AEDT
    expect(offsetLabel(Date.UTC(2026, 6, 15), "Australia/Sydney")).toBe("UTC+10:00");  // AEST
    expect(offsetLabel(t, "Europe/London")).toBe("UTC+00:00"); expect(offsetLabel(t, "America/New_York")).toBe("UTC-05:00");
    expect(offsetLabel(t, "Asia/Kolkata")).toBe("UTC+05:30"); expect(offsetLabel(t, "UTC")).toBe("UTC+00:00");
  });
  it("shows the Australian abbreviation when the browser knows it", () => { expect(zoneTag(t, "Australia/Brisbane")).toMatch(/UTC\+10:00$/); });
  it("formats an instant in a zone", () => { expect(fmtInZone(t, "Australia/Brisbane")).toBe("2026-01-15 22:00:00"); expect(fmtInZone(t, "UTC")).toBe("2026-01-15 12:00:00"); expect(zoneParts(t, "Australia/Brisbane").w).toBe(4); });
});
describe("wall clock -> instant", () => {
  it("normal times", () => { expect(zonedToInstant(2026, 1, 15, 22, 0, 0, "Australia/Brisbane")).toEqual({ ms: t, status: "ok" }); });
  it("a time skipped by daylight saving is flagged", () => { expect(zonedToInstant(2026, 10, 4, 2, 30, 0, "Australia/Sydney").status).toBe("gap"); });
  it("a time that happens twice is flagged and returns both", () => {
    const r = zonedToInstant(2026, 4, 5, 2, 30, 0, "Australia/Sydney"); expect(r.status).toBe("ambiguous"); expect(r.alt - r.ms).toBe(36e5);
  });
  it("parses typed text", () => {
    expect(parseInZone("2026-01-15 22:00:00", "Australia/Brisbane").ms).toBe(t);
    expect(parseInZone("2026-01-15", "UTC").ms).toBe(Date.UTC(2026, 0, 15));
    expect(parseInZone("2026-02-30", "UTC").error).toBeTruthy(); expect(parseInZone("nope", "UTC").error).toBeTruthy();
  });
});
describe("nextInZone", () => {
  it("finds 09:00 Brisbane (which is 23:00 UTC the day before)", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 0, 15, 12, 0, 0)));  // 22:00 Brisbane
    const runs = nextInZone("Australia/Brisbane", (w) => w.h === 9 && w.mi === 0);
    expect(runs).toHaveLength(5); expect(runs[0].toISOString()).toBe("2026-01-15T23:00:00.000Z"); expect(fmtInZone(runs[0].getTime(), "Australia/Brisbane")).toBe("2026-01-16 09:00:00");
  });
  it("follows daylight saving: 09:00 Sydney is 22:00 UTC in summer and 23:00 UTC in winter", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 2, 28, 0, 0, 0)));
    const runs = nextInZone("Australia/Sydney", (w) => w.h === 9 && w.mi === 0, [0], { count: 12 });
    const utcHours = new Set(runs.map((d) => d.getUTCHours())); expect([...utcHours].sort()).toEqual([22, 23]);
    expect(runs.every((d) => fmtInZone(d.getTime(), "Australia/Sydney").endsWith("09:00:00"))).toBe(true);
  });
  it("honours seconds and skips seconds already past in the current minute", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 0, 15, 12, 0, 30)));
    const runs = nextInZone("UTC", (w) => w.mi === 0, [0, 45], { count: 3 });
    expect(runs.map((d) => d.toISOString())).toEqual(["2026-01-15T12:00:45.000Z", "2026-01-15T13:00:00.000Z", "2026-01-15T13:00:45.000Z"]);
  });
});
