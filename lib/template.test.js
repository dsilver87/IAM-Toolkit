import { describe, it, expect } from "vitest";
import { shiftDate, parseSet, serializeSet, templateVars, expandDefaults, isoLocal } from "./template.js";

const COLS = ["username", "statuskey", "enddate", "comments", "customproperty60", "customproperty65"];
const DEF = { enddate: "{today+60}", comments: "User Terminated By - {ticket} - Extending access due to TA/TB split until {enddate}", customproperty65: "Rehire" };
const TODAY = new Date(2026, 11, 15);

describe("saved set text", () => {
  it("a plain set stays a one-line comma list and reads back the same", () => {
    expect(serializeSet(["username", "enddate"], {})).toBe("username,enddate");
    expect(parseSet("username,enddate")).toEqual({ columns: ["username", "enddate"], defaults: {} });
    expect(parseSet(" username , enddate \n")).toEqual({ columns: ["username", "enddate"], defaults: {} });
  });
  it("defaults go on a second line and round-trip, including commas and quotes", () => {
    const d = { ...DEF, comments: 'He said "ok", then left {ticket}' };
    const t = serializeSet(COLS, d);
    expect(t.split("\n")[0]).toBe(COLS.join(","));
    expect(parseSet(t)).toEqual({ columns: COLS, defaults: { enddate: "{today+60}", comments: d.comments, customproperty65: "Rehire" } });
  });
  it("ignores defaults for columns that aren't in the set", () => {
    expect(serializeSet(["username"], { enddate: "x" })).toBe("username");
  });
});

describe("expandDefaults", () => {
  it("today+60 from 2026-12-15 is 2027-02-13", () => { expect(isoLocal(new Date(2026, 11, 15 + 60))).toBe("2027-02-13"); });
  it("fills enddate, comment and Rehire; leaves cleared columns blank", () => {
    const r = expandDefaults(COLS, DEF, { ticket: "INC123" }, TODAY);
    expect(r.values).toEqual(["", "", "2027-02-13", "User Terminated By - INC123 - Extending access due to TA/TB split until 2027-02-13", "", "Rehire"]);
    expect(r.missing).toEqual([]);
  });
  it("reports an untyped value and leaves its placeholder", () => {
    const r = expandDefaults(COLS, DEF, {}, TODAY);
    expect(r.missing).toEqual(["ticket"]);
    expect(r.values[3]).toContain("{ticket}");
  });
  it("supports {today}, {today-7} and spaces, and is case-insensitive on names", () => {
    const r = expandDefaults(["a", "b", "c"], { a: "{today}", b: "{ Today - 7 }", c: "{TICKET}/{A}" }, { Ticket: "X" }, TODAY);
    expect(r.values).toEqual(["2026-12-15", "2026-12-08", "X/2026-12-15"]);
  });
  it("crosses month and year ends in local time", () => {
    expect(expandDefaults(["d"], { d: "{today+30}" }, {}, new Date(2026, 11, 31)).values[0]).toBe("2027-01-30");
  });
  it("a column that refers to itself doesn't loop", () => {
    expect(expandDefaults(["a"], { a: "x{a}" }, {}, TODAY).values[0]).toBe("x{a}");
  });
});

describe("templateVars", () => {
  it("lists only the values you type: not dates, not columns", () => {
    expect(templateVars(COLS, DEF)).toEqual(["ticket"]);
    expect(templateVars(COLS, { comments: "{Ticket} {ticket} {reason}" })).toEqual(["Ticket", "reason"]);
    expect(templateVars(COLS, {})).toEqual([]);
  });
});

describe("date placeholders with d, m and y", () => {
  const f = (tok, d = TODAY) => expandDefaults(["x"], { x: tok }, {}, d).values[0];
  it("a bare number is days, and d means the same", () => { expect(f("{today+60}")).toBe("2027-02-13"); expect(f("{today+60d}")).toBe("2027-02-13"); expect(f("{today - 7 d}")).toBe("2026-12-08"); });
  it("months and years", () => {
    expect(f("{today+2m}")).toBe("2027-02-15"); expect(f("{today+1y}")).toBe("2027-12-15");
    expect(f("{today-1m}")).toBe("2026-11-15"); expect(f("{today-1y}")).toBe("2025-12-15"); expect(f("{today+0m}")).toBe("2026-12-15");
  });
  it("is case-insensitive about the unit", () => { expect(f("{TODAY+1Y}")).toBe("2027-12-15"); });
  it("month ends clamp to the last day of the shorter month", () => {
    expect(f("{today+1m}", new Date(2027, 0, 31))).toBe("2027-02-28");
    expect(f("{today+1y}", new Date(2028, 1, 29))).toBe("2029-02-28");
    expect(f("{today-1m}", new Date(2027, 2, 31))).toBe("2027-02-28");
  });
  it("rolls over the year", () => { expect(f("{today+3m}", new Date(2026, 10, 30))).toBe("2027-02-28"); expect(f("{today-13m}", new Date(2026, 0, 10))).toBe("2024-12-10"); });
  it("these tokens are not asked for as typed values", () => { expect(templateVars(["x"], { x: "{today+1y} {today-3m}" })).toEqual([]); });
  it("shiftDate works on its own", () => { expect(isoLocal(shiftDate(new Date(2026, 11, 15), "+", 1, "y"))).toBe("2027-12-15"); });
});

describe("references to a column with no fill value", () => {
  it("reports them instead of quietly leaving the text empty", () => {
    const r = expandDefaults(["enddate", "comments"], { comments: "until {enddate}" }, {}, TODAY);
    expect(r.emptyRefs).toEqual([{ column: "comments", ref: "enddate" }]);
    expect(expandDefaults(["enddate", "comments"], { enddate: "{today+60}", comments: "until {enddate}" }, {}, TODAY).emptyRefs).toEqual([]);
  });
});
