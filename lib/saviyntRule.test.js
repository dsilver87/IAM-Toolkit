import { describe, it, expect } from "vitest";
import { buildCondition, parseSaviyntAtom, SAVIYNT_ATOM_RE, operatorsForSaviyntAttr, newRuleRow, SAVIYNT_ATTRIBUTES } from "./saviyntRule.js";
import { assembleWithGroups, parseAssembledConditions } from "./ruleAssembly.js";

function roundTrip(original) {
  const skeletons = parseAssembledConditions(original, /AND|OR/i, SAVIYNT_ATOM_RE);
  const rows = skeletons.map((s) => {
    const atom = parseSaviyntAtom(s.conditionText);
    return { ...atom, groupOpen: s.groupOpen, groupClose: s.groupClose, joiner: (s.joiner || "AND").toUpperCase() };
  });
  return assembleWithGroups(rows, buildCondition);
}

describe("Saviynt rule reverse-parser round-trip", () => {
  it("round-trips a simple isupdated + equals rule", () => {
    const original = "(##a.customproperty14 isupdated##) AND (a.username = 'DarshanBA')";
    expect(roundTrip(original)).toBe(original);
  });

  it("round-trips nested bracket grouping", () => {
    const original = "(a.country = 'US') AND ((a.department = 'Sales') OR (a.department = 'Marketing'))";
    expect(roundTrip(original)).toBe(original);
  });

  it("round-trips an in-list condition", () => {
    const original = "(a.userType in ('Member','Guest'))";
    expect(roundTrip(original)).toBe(original);
  });

  it("round-trips a date-before-curdate condition", () => {
    const original = "(date(a.enddate) < curdate())";
    expect(roundTrip(original)).toBe(original);
  });

  it("round-trips an adddate offset condition", () => {
    const original = "(date(a.enddate) < adddate(curdate(), 21))";
    expect(roundTrip(original)).toBe(original);
  });

  it("round-trips in-list combined with a nested date condition (regression: parens-within-a-condition used to mis-split atoms)", () => {
    const original = "(a.userType in ('Member','Guest')) AND (date(a.enddate) >= adddate(curdate(), -30))";
    expect(roundTrip(original)).toBe(original);
  });

  it("parses a real-world rule where only the first condition is individually wrapped in parens (regression: assumed every condition had its own wrapping parens)", () => {
    const original = "(##a.customproperty65 isupdated##) AND a.customproperty65 LIKE '%Disable - Active Directory - Admin%' AND a.employeeType NOT IN ('Student', 'Co-Lab')";
    const skeletons = parseAssembledConditions(original, /AND|OR/i, SAVIYNT_ATOM_RE);
    expect(skeletons).toHaveLength(3);
    const rows = skeletons.map((s) => parseSaviyntAtom(s.conditionText));
    expect(rows[0]).toMatchObject({ attr: "customproperty65", op: "isupdated" });
    expect(rows[1]).toMatchObject({ attr: "customproperty65", op: "like", value: "Disable - Active Directory - Admin" });
    expect(rows[2]).toMatchObject({ attr: "employeeType", op: "notin", value: "Student,Co-Lab" });
  });

  it("builds and round-trips a not-in condition", () => {
    const cond = buildCondition({ attr: "employeeType", op: "notin", value: "Student,Co-Lab" });
    expect(cond).toBe("a.employeeType not in ('Student','Co-Lab')");
    const parsed = parseSaviyntAtom(cond);
    expect(parsed).toEqual({ attr: "employeeType", op: "notin", value: "Student,Co-Lab" });
  });

  it("offers not-in as an operator for string attributes", () => {
    const ops = operatorsForSaviyntAttr("employeeType").map((o) => o.id);
    expect(ops).toContain("notin");
  });
});

describe("newRuleRow default attribute", () => {
  it("defaults to the first attribute in the alphabetized list, not an arbitrary custom property", () => {
    const row = newRuleRow();
    expect(row.attr).toBe(SAVIYNT_ATTRIBUTES[0]);
    expect(row.attr).not.toBe("customproperty14");
  });

  it("the default operator is valid for the default attribute's type", () => {
    const row = newRuleRow();
    const validOps = operatorsForSaviyntAttr(row.attr).map((o) => o.id);
    expect(validOps).toContain(row.op);
  });
});

import { isSaviyntGuiRule as _isGui, parseSaviyntGuiRule as _parseGui, buildCondition as _bc } from "./saviyntRule.js";
import { assembleWithGroups as _asm, bracketsBalanced as _bal } from "./ruleAssembly.js";
import { saviyntNeedsWrap as _nw } from "./saviyntRule.js";

const SAMPLE = "( Users.systemUserName is updated OR Users.username is updated OR Users.firstname is updated OR Users.lastname is updated OR Users.customproperty1 is updated OR Users.encryptedCp1 is updated OR Users.statuskey is updated OR Users.customproperty2 is updated OR Users.locationnumber is updated OR Users.locationdesc is updated OR Users.jobCode is updated OR Users.jobDescription is updated OR Users.departmentname is updated OR Users.customproperty3 is updated OR Users.comments is updated OR Users.customproperty4 is updated OR Users.customproperty5 is updated OR Users.customproperty6 is updated OR Users.location is updated OR Users.email is updated OR Users.customproperty7 is updated OR Users.displayname is updated OR Users.customproperty16 is updated OR Users.customproperty17 is updated OR Users.customproperty18 is updated OR Users.customproperty10 is updated OR Users.customproperty11 is updated OR Users.customproperty12 is updated OR Users.customproperty13 is updated OR Users.customproperty14 is updated OR Users.customproperty9 is updated ) AND ( Users.employeeType =Student ) AND";

describe("Saviynt GUI rule import", () => {
  it("detects GUI vs Advance Config text", () => {
    expect(_isGui(SAMPLE)).toBe(true);
    expect(_isGui("(##a.username isupdated##) AND a.x = 'y'")).toBe(false);
  });
  it("imports the real sample into the right Advance Config", () => {
    const rows = _parseGui(SAMPLE);
    expect(rows).toHaveLength(32);
    expect(rows[0]).toMatchObject({ attr: "systemUserName", op: "isupdated", groupOpen: 1, groupClose: 0 });
    expect(rows[30]).toMatchObject({ attr: "customproperty9", groupClose: 1 });
    expect(rows[31]).toMatchObject({ attr: "employeeType", op: "eq", value: "Student", joiner: "AND", groupOpen: 1, groupClose: 1 });
    expect(_bal(rows)).toBe(true);
    const out = _asm(rows, _bc, _nw);
    expect(out.startsWith("((##a.systemUserName isupdated##) OR (##a.username isupdated##)")).toBe(true);
    expect(out.endsWith("OR (##a.customproperty9 isupdated##)) AND (a.employeeType = 'Student')")).toBe(true);
  });
  it("handles other operators, quotes and values with spaces/brackets", () => {
    const r = _parseGui("Users.title like %Manager% AND Users.employeeType in (Staff,Casual Staff) OR Users.department != Arts and Sciences (Hons) AND Users.email is not null");
    expect(r.map((x) => [x.attr, x.op, x.value, x.joiner])).toEqual([
      ["title", "like", "Manager", "AND"],
      ["employeeType", "in", "Staff,Casual Staff", "AND"],
      ["department", "neq", "Arts and Sciences (Hons)", "OR"],
      ["email", "isnotnull", "", "AND"],
    ]);
  });
  it("handles quoted values and date operators", () => {
    const r = _parseGui("Users.username = 'jdoe' AND Users.enddate < curdate() AND Users.startdate >= 2026-01-31");
    expect(r[0].value).toBe("jdoe");
    expect(r[1]).toMatchObject({ op: "datelt", dateMode: "today" });
    expect(r[2]).toMatchObject({ op: "dategte", dateMode: "specific", dateValue: "2026-01-31" });
  });
  it("errors clearly on bad input", () => {
    expect(() => _parseGui("Users.username frobnicates 5")).toThrow(/Unknown operator/);
    expect(() => _parseGui("Users.username =")).toThrow(/no value/);
    expect(() => _parseGui("Users.title < 5")).toThrow(/date attribute/);
  });
});
