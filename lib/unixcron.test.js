import { describe, it, expect } from "vitest";
import { describeUnixCron, unixToQuartz, quartzToUnix, unixDowNumeric } from "./unixcron.js";

describe("describeUnixCron", () => {
  it("describes weekday schedule and finds 5 weekday runs", () => {
    const r = describeUnixCron("0 7,11,13,17 * * 1-5");
    expect(r.pretty).toBe("at 07:00, 11:00, 13:00, 17:00, on Monday to Friday");
    expect(r.next).toHaveLength(5);
    expect(r.next.every((d) => d.getDay() >= 1 && d.getDay() <= 5)).toBe(true);
  });
  it("treats 0 and 7 as Sunday", () => {
    expect(describeUnixCron("0 0 * * 7").next.every((d) => d.getDay() === 0)).toBe(true);
    expect(describeUnixCron("0 0 * * SUN").pretty).toBe("at 00:00, on Sunday");
  });
  it("supports macros", () => { expect(describeUnixCron("@daily").pretty).toBe("at 00:00"); });
  it("ORs dom and dow when both restricted", () => {
    const r = describeUnixCron("0 0 13 * 5");
    expect(r.note).toMatch(/EITHER/);
    expect(r.next.every((d) => d.getDate() === 13 || d.getDay() === 5)).toBe(true);
  });
  it("rejects Quartz-only syntax and wrong field counts", () => {
    expect(describeUnixCron("0 0 9 ? * *").error).toMatch(/Quartz/);
    expect(describeUnixCron("0 9 ? * *").error).toMatch(/'\?'/);
    expect(describeUnixCron("0 9 L * *").error).toBeTruthy();
    expect(describeUnixCron("0 9 * * 8").error).toBeTruthy();
  });
});

describe("conversion", () => {
  it("unix -> quartz", () => {
    expect(unixToQuartz("0 9 * * 1-5").expr).toBe("0 0 9 ? * MON-FRI");
    expect(unixToQuartz("*/15 8-18 * * 1-5").expr).toBe("0 */15 8-18 ? * MON-FRI");
    expect(unixToQuartz("30 2 1 * *").expr).toBe("0 30 2 1 * ?");
    expect(unixToQuartz("0 0 * * 0,6").expr).toBe("0 0 0 ? * SUN,SAT");
    expect(unixToQuartz("@daily").expr).toBe("0 0 0 ? * *");
  });
  it("unix -> quartz offers two schedules when both day fields are set", () => {
    const r = unixToQuartz("0 0 13 * 5");
    expect(r.expr).toBeUndefined();
    expect(r.alternatives).toEqual(["0 0 0 13 * ?", "0 0 0 ? * FRI"]);
  });
  it("quartz -> unix shifts numeric days by one", () => {
    expect(quartzToUnix("0 0 9 ? * MON-FRI").expr).toBe("0 9 * * 1-5");
    expect(quartzToUnix("0 0 9 ? * 2-6").expr).toBe("0 9 * * 1-5");
    expect(quartzToUnix("0 0 0 ? * 1").expr).toBe("0 0 * * 0");
    expect(quartzToUnix("0 0 7,11,13,17 ? * MON,TUE,WED,THU,FRI *").expr).toBe("0 7,11,13,17 * * 1,2,3,4,5");
    expect(quartzToUnix("0 0/5 * ? * *").expr).toBe("0-59/5 * * * *");
    expect(quartzToUnix("0 30 2 1 * ?").expr).toBe("30 2 1 * *");
  });
  it("quartz -> unix refuses what Unix can't do", () => {
    expect(quartzToUnix("30 0 9 ? * *").error).toMatch(/seconds/);
    expect(quartzToUnix("0 0 9 ? * * 2027").error).toMatch(/year/);
    expect(quartzToUnix("0 0 9 L * ?").error).toMatch(/modifiers/);
  });
  it("round-trips", () => {
    for (const u of ["0 9 * * 1-5", "*/10 * * * *", "15 3 1 6 *", "0 0 * * 0"]) {
      expect(quartzToUnix(unixToQuartz(u).expr).expr).toBe(u === "*/10 * * * *" ? "*/10 * * * *" : u);
    }
  });
  it("names -> numbers for builder output", () => { expect(unixDowNumeric("MON,TUE")).toBe("1,2"); });
});
