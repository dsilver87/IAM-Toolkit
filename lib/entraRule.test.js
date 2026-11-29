import { describe, it, expect } from "vitest";
import { formatEntraValue, ENTRA_OPERATORS, parseEntraAtom, operatorsForEntraAttr, ENTRA_ATOM_RE, entraAtomRe, newEntraRow, ENTRA_ATTRIBUTES, entraAttrType, buildEntraCondition, entraNeedsWrap, entraImplicitWrap } from "./entraRule.js";
import { assembleWithGroups, parseAssembledConditions } from "./ruleAssembly.js";

function roundTrip(original) {
  const skeletons = parseAssembledConditions(original, /-and|-or/i, ENTRA_ATOM_RE, entraImplicitWrap);
  const rows = skeletons.map((s) => {
    const atom = parseEntraAtom(s.conditionText);
    return { ...atom, groupOpen: s.groupOpen, groupClose: s.groupClose, joiner: (s.joiner || "-and").toLowerCase() };
  });
  return assembleWithGroups(rows, buildEntraCondition, entraNeedsWrap);
}

describe("Entra rule reverse-parser round-trip", () => {
  it("round-trips a boolean + string condition", () => {
    const original = '(user.accountEnabled -eq true) -and (user.department -eq "Sales")';
    expect(roundTrip(original)).toBe(original);
  });

  it("round-trips nested brackets with -contains", () => {
    const original = '(user.accountEnabled -eq true) -and ((user.department -eq "Sales") -or (user.displayName -contains "Contoso"))';
    expect(roundTrip(original)).toBe(original);
  });

  it("round-trips an -in list condition", () => {
    const original = '(user.userType -in ["Member","Guest"])';
    expect(roundTrip(original)).toBe(original);
  });

  it("parses conditions that aren't individually wrapped in parens (regression: assumed every condition had its own wrapping parens)", () => {
    const original = 'user.accountEnabled -eq true -and user.department -eq "Sales" -and user.userType -notIn ["Guest"]';
    const skeletons = parseAssembledConditions(original, /-and|-or/i, ENTRA_ATOM_RE);
    expect(skeletons).toHaveLength(3);
    const rows = skeletons.map((s) => parseEntraAtom(s.conditionText));
    expect(rows[0]).toMatchObject({ attr: "accountEnabled", op: "eq", value: "true" });
    expect(rows[1]).toMatchObject({ attr: "department", op: "eq", value: "Sales" });
    expect(rows[2]).toMatchObject({ attr: "userType", op: "notIn", value: "Guest" });
  });
});

describe("operatorsForEntraAttr (type gating)", () => {
  it("only offers date operators for date-typed attributes", () => {
    const ops = operatorsForEntraAttr("employeeHireDate").map((o) => o.id);
    expect(ops).toContain("le");
    expect(ops).toContain("ge");
    expect(ops).not.toContain("contains");
    expect(ops).not.toContain("startsWith");
  });

  it("only offers eq/ne for boolean-typed attributes", () => {
    const ops = operatorsForEntraAttr("accountEnabled").map((o) => o.id);
    expect(ops).toEqual(["eq", "ne"]);
  });

  it("offers string operators for a generic string attribute", () => {
    const ops = operatorsForEntraAttr("department").map((o) => o.id);
    expect(ops).toContain("contains");
    expect(ops).toContain("startsWith");
    expect(ops).not.toContain("le");
  });
});

describe("newEntraRow default attribute", () => {
  it("defaults to the first attribute in the alphabetized list, not an arbitrary hardcoded one", () => {
    const row = newEntraRow();
    expect(row.attr).toBe(ENTRA_ATTRIBUTES[0]);
    expect(row.attr).not.toBe("department");
  });

  it("valueType correctly matches the default attribute's actual type (regression: could default to a boolean attr with valueType 'string')", () => {
    const row = newEntraRow();
    const expectedType = entraAttrType(row.attr) === "boolean" ? "bool" : "string";
    expect(row.valueType).toBe(expectedType);
  });

  it("the default operator is valid for the default attribute's type", () => {
    const row = newEntraRow();
    const validOps = operatorsForEntraAttr(row.attr).map((o) => o.id);
    expect(validOps).toContain(row.op);
  });
});

describe("Entra rule syntax from Microsoft's documentation", () => {
  const same = (rule) => expect(roundTrip(rule)).toBe(rule);
  it("-not, as in the docs example", () => same('(user.department -eq "Sales") -and -not (user.jobTitle -startsWith "SDE")'));
  it("-not inside groups", () => same('(user.accountEnabled -eq true) -and ((user.country -eq "US") -or -not (user.city -eq "Paris"))'));
  it("-endsWith / -notEndsWith", () => { same('(user.mail -notEndsWith "@Contoso.com")'); same('(user.mailNickName -endsWith "-vendor")'); });
  it("null is unquoted, quoted null is a string", () => {
    same("(user.department -eq null)"); same("(user.mail -ne null)"); same("(user.objectId -ne null) -and (user.userType -eq \"Member\")");
    same('(user.employeeId -ne "null")');
    expect(parseEntraAtom("user.mail -ne null")).toMatchObject({ valueType: "null", value: "" });
    expect(parseEntraAtom('user.employeeId -ne "null"')).toMatchObject({ valueType: "string", value: "null" });
  });
  it("string collections use -any / -all with _", () => {
    same('(user.proxyAddresses -any (_ -startsWith "contoso"))');
    same('(user.otherMails -any (_ -endsWith "@contoso.com"))');
    same('(user.proxyAddresses -any (_ -notEndsWith "@outlook.com"))');
    same('(user.proxyAddresses -all (_ -notStartsWith "smtp:old"))');
    expect(buildEntraCondition({ attr: "proxyAddresses", op: "startsWith", value: "SMTP: a@b.c", quant: "any" })).toBe('user.proxyAddresses -any (_ -startsWith "SMTP: a@b.c")');
  });
  it("memberOf", () => {
    same("(user.memberOf -any (group.objectId -in ['aaaaaaaa-0000-1111-2222-bbbbbbbbbbbb','cccccccc-0000-1111-2222-dddddddddddd']))");
    expect(parseEntraAtom("user.memberOf -any (group.objectId -in ['x'])")).toMatchObject({ attr: "memberOf", op: "in", value: "x", quant: "any" });
  });
  it("assignedPlans", () => {
    same('(user.assignedPlans -any (assignedPlan.servicePlanId -eq "efb87545-963c-4e0d-99df-69c6916d9eb0" -and assignedPlan.capabilityStatus -eq "Enabled"))');
    same('(user.assignedPlans -any (assignedPlan.service -eq "SCO"))');
    same('-not (user.assignedPlans -any (assignedPlan.service -eq "SCO" -and assignedPlan.capabilityStatus -eq "Enabled"))');
  });
  it("employeeHireDate: fixed dates and system.now", () => {
    same('(user.employeeHireDate -eq "2020-06-10T00:00:00Z")');
    same("(user.employeeHireDate -le 2020-06-10T18:13:20Z)");
    same("(user.employeeHireDate -ge system.now -plus p1d)");
    same("(user.employeeHireDate -ge system.now)");
    expect(buildEntraCondition({ attr: "employeeHireDate", op: "le", value: "2020-06-10", valueType: "date" })).toBe("user.employeeHireDate -le 2020-06-10T00:00:00Z");
    expect(buildEntraCondition({ attr: "employeeHireDate", op: "eq", value: "2020-06-10", valueType: "date" })).toBe('user.employeeHireDate -eq "2020-06-10T00:00:00Z"');
    expect(buildEntraCondition({ attr: "employeeHireDate", op: "ge", value: "30", valueType: "now" })).toBe("user.employeeHireDate -ge system.now -plus p30d");
    expect(buildEntraCondition({ attr: "employeeHireDate", op: "ge", value: "0", valueType: "now" })).toBe("user.employeeHireDate -ge system.now");
  });
  it("escapes quotes: backtick for double quotes, doubled single quotes", () => {
    expect(buildEntraCondition({ attr: "displayName", op: "eq", value: `say "hi"`, valueType: "string" })).toBe('user.displayName -eq "say `"hi`""');
    expect(buildEntraCondition({ attr: "displayName", op: "eq", value: "O'Brien", valueType: "string" })).toBe('user.displayName -eq "O\'\'Brien"');
    same('(user.displayName -eq "say `"hi`"")'); same('(user.displayName -eq "O\'\'Brien")');
    expect(parseEntraAtom("user.displayName -eq \"O''Brien\"").value).toBe("O'Brien");
    expect(buildEntraCondition({ attr: "department", op: "in", value: "A,B'C", valueType: "string" })).toBe('user.department -in ["A","B\'\'C"]');
  });
  it("offers the right operators per property kind", () => {
    const ids = (a) => operatorsForEntraAttr(a).map((o) => o.id);
    expect(ids("mail")).toContain("endsWith"); expect(ids("mail")).toContain("notEndsWith");
    expect(ids("proxyAddresses")).toContain("endsWith"); expect(ids("proxyAddresses")).not.toContain("in");
    expect(ids("memberOf")).toEqual(["in", "notIn"]);
    expect(ids("assignedPlans")).toEqual(["eq"]);
    expect(ids("employeeHireDate")).toEqual(["eq", "ne", "le", "ge"]);
    expect(entraAttrType("proxyAddresses")).toBe("collection"); expect(entraAttrType("memberOf")).toBe("memberOf"); expect(entraAttrType("assignedPlans")).toBe("plans");
  });
  it("negated rows get -not ( ), others get one wrapping pair", () => {
    const rows = [newEntraRow({ attr: "department", value: "Sales", valueType: "string" }), newEntraRow({ attr: "jobTitle", op: "startsWith", value: "SDE", valueType: "string", joiner: "-and", negate: true })];
    expect(assembleWithGroups(rows, buildEntraCondition, entraNeedsWrap)).toBe('(user.department -eq "Sales") -and -not (user.jobTitle -startsWith "SDE")');
  });
});

describe("device rules", () => {
  const roundTrip = (rule) => {
    const sk = parseAssembledConditions(rule, /-and|-or/i, entraAtomRe("device"), entraImplicitWrap);
    const rows = sk.map((s) => newEntraRow({ ...parseEntraAtom(s.conditionText, "device"), groupOpen: s.groupOpen, groupClose: s.groupClose, joiner: (s.joiner || "-and").toLowerCase() }));
    return assembleWithGroups(rows, (r) => buildEntraCondition(r, "device"), entraNeedsWrap);
  };
  it("builds device. conditions", () => {
    expect(buildEntraCondition({ attr: "deviceOSType", op: "eq", value: "Windows", valueType: "string" }, "device")).toBe('device.deviceOSType -eq "Windows"');
    expect(buildEntraCondition({ attr: "isRooted", op: "eq", value: "true", valueType: "bool" }, "device")).toBe("device.isRooted -eq true");
    expect(buildEntraCondition({ attr: "devicePhysicalIds", op: "startsWith", value: "[ZTDId]", quant: "any" }, "device")).toBe('device.devicePhysicalIds -any (_ -startsWith "[ZTDId]")');
    expect(buildEntraCondition({ attr: "memberOf", op: "in", value: "abc", quant: "any" }, "device")).toBe("device.memberOf -any (group.objectId -in ['abc'])");
  });
  it("user builds are unchanged by default", () => { expect(buildEntraCondition({ attr: "city", op: "eq", value: "A", valueType: "string" })).toBe('user.city -eq "A"'); });
  it("types the device attributes", () => {
    expect(entraAttrType("isRooted")).toBe("boolean"); expect(entraAttrType("devicePhysicalIds")).toBe("collection"); expect(entraAttrType("devicePhysicalIDs")).toBe("collection");
    expect(entraAttrType("deviceOSType")).toBe("string");
  });
  it("round-trips Microsoft's documented device examples", () => {
    for (const r of [
      '(device.deviceOSType -eq "Windows") -and (device.deviceOwnership -eq "Company")',
      '(device.deviceOSType -eq "iPad") -or (device.deviceOSType -eq "iPhone")',
      '(device.deviceOSVersion -startsWith "10.0.1") -and (device.deviceTrustType -eq "AzureAD")',
      '(device.devicePhysicalIds -any (_ -eq "[OrderID]:179887111881"))',
      '(device.extensionAttribute1 -eq "x") -and (device.isRooted -eq false) -and -not (device.managementType -eq "MDM")',
      "(device.memberOf -any (group.objectId -in ['abc']))",
    ]) expect(roundTrip(r)).toBe(r);
  });
  it("accepts Microsoft's unparenthesised -any _ form and fixes the attribute case", () => {
    expect(roundTrip('(device.devicePhysicalIDs -any _ -startsWith "[ZTDId]")')).toBe('(device.devicePhysicalIds -any (_ -startsWith "[ZTDId]"))');
  });
  it("the user parser does not accept device. expressions and vice versa", () => {
    expect('(device.city -eq "A")'.match(ENTRA_ATOM_RE)).toBeNull();
    expect('(user.city -eq "A")'.match(entraAtomRe("device"))).toBeNull();
  });
});
