import { describe, it, expect } from "vitest";
import { simplifyRegex, covers, entraTips } from "./entraTips.js";
import { newEntraRow, buildEntraCondition, entraNeedsWrap, parseEntraAtom, ENTRA_ATOM_RE, entraImplicitWrap } from "./entraRule.js";
import { assembleWithGroups, parseAssembledConditions } from "./ruleAssembly.js";

const gen = (rows) => assembleWithGroups(rows, buildEntraCondition, entraNeedsWrap);
const load = (rule) => parseAssembledConditions(rule, /-and|-or/i, ENTRA_ATOM_RE, entraImplicitWrap)
  .map((s) => newEntraRow({ ...parseEntraAtom(s.conditionText), groupOpen: s.groupOpen, groupClose: s.groupClose, joiner: (s.joiner || "-and").toLowerCase() }));
const apply = (rule, k = 0) => { const rows = load(rule), t = entraTips(rows).filter((x) => x.fix)[k]; return gen(t.fix(rows)); };

describe("simplifyRegex", () => {
  it("maps literal patterns onto cheaper operators without changing meaning", () => {
    expect(simplifyRegex("^Lag")).toMatchObject({ op: "startsWith", value: "Lag" });
    expect(simplifyRegex("^Lag.*")).toMatchObject({ op: "startsWith", value: "Lag" });
    expect(simplifyRegex("@contoso\\.com$")).toMatchObject({ op: "endsWith", value: "@contoso.com", note: "" });
    expect(simplifyRegex(".*@Contoso.com$")).toMatchObject({ op: "endsWith", value: "@Contoso.com" });
    expect(simplifyRegex(".*@Contoso.com$").note).toMatch(/dot/);
    expect(simplifyRegex("^Lagos$")).toMatchObject({ op: "eq", value: "Lagos" });
    expect(simplifyRegex("ago")).toMatchObject({ op: "contains", value: "ago" }); // not startsWith: unanchored
    expect(simplifyRegex(".*ago.*")).toMatchObject({ op: "contains", value: "ago" });
    expect(simplifyRegex(".*@Contoso.com$", true).op).toBe("notEndsWith");
    expect(simplifyRegex("^Lagos$", true).op).toBe("ne");
  });
  it("leaves real regexes alone", () => {
    for (const p of ["^(Lagos|Abuja)$", "a+b", "[0-9]{3}", "^\\d+$", "a.*b", ""]) expect(simplifyRegex(p)).toBeNull();
  });
});

describe("covers", () => {
  const r = (op, value) => ({ op, value });
  it("works out which condition includes the other", () => {
    expect(covers(r("startsWith", "Lag"), r("eq", "Lagos"))).toBe(true);
    expect(covers(r("eq", "Lagos"), r("startsWith", "Lag"))).toBe(false);
    expect(covers(r("startsWith", "Lag"), r("startsWith", "Lagos"))).toBe(true);
    expect(covers(r("endsWith", "@x.com"), r("eq", "A@X.com"))).toBe(true);
    expect(covers(r("contains", "ag"), r("startsWith", "Lag"))).toBe(true);
    expect(covers(r("eq", "a"), r("eq", "A"))).toBe(true);
    expect(covers(r("ne", "a"), r("ne", "a"))).toBe(false);
  });
});

describe("tips", () => {
  const texts = (rule) => entraTips(load(rule)).map((t) => t.text);
  it("rewrites a literal -match; flags a real regex and -contains without a fix", () => {
    expect(apply('(user.city -match "^Lag")')).toBe('(user.city -startsWith "Lag")');
    expect(apply('(user.mail -notMatch ".*@Contoso.com$")')).toBe('(user.mail -notEndsWith "@Contoso.com")');
    const t = entraTips(load('(user.city -match "^(A|B)$")')); expect(t).toHaveLength(1); expect(t[0].fix).toBeUndefined();
    expect(texts('(user.city -contains "ago")')[0]).toMatch(/-contains/);
  });
  it("combines -eq/-or runs into -in, as in Microsoft's example", () => {
    const rule = '(user.city -eq "Lagos") -or (user.city -eq "Ibadan") -or (user.city -eq "Kaduna")';
    expect(apply(rule)).toBe('(user.city -in ["Lagos","Ibadan","Kaduna"])');
  });
  it("combines -ne/-and runs into -notIn", () => {
    expect(apply('(user.city -ne "Lagos") -and (user.city -ne "Ibadan") -and (user.city -ne "Abuja")')).toBe('(user.city -notIn ["Lagos","Ibadan","Abuja"])');
    expect(apply('(user.department -eq "Accounts") -and (user.city -ne "Lagos") -and (user.city -ne "Abuja")')).toBe('(user.department -eq "Accounts") -and (user.city -notIn ["Lagos","Abuja"])');
  });
  it("keeps brackets and other conditions when merging inside a group", () => {
    expect(apply('(user.accountEnabled -eq true) -and ((user.city -eq "A") -or (user.city -eq "B"))')).toBe('(user.accountEnabled -eq true) -and ((user.city -in ["A","B"]))');
  });
  it("won't merge -or runs that sit next to -and (precedence), and says so", () => {
    const rule = '(user.country -eq "NG") -and (user.city -eq "A") -or (user.city -eq "B")';
    const t = entraTips(load(rule)); expect(t).toHaveLength(1); expect(t[0].fix).toBeUndefined(); expect(t[0].text).toMatch(/by hand/);
  });
  it("won't merge values containing commas", () => {
    const t = entraTips(load('(user.city -eq "Smith, J") -or (user.city -eq "B")')); expect(t[0].fix).toBeUndefined();
  });
  it("different attributes or negated rows are not merged", () => {
    expect(entraTips(load('(user.city -eq "A") -or (user.state -eq "B")'))).toEqual([]);
    expect(entraTips(load('(user.city -eq "A") -or -not (user.city -eq "B")'))).toEqual([]);
  });
  it("removes redundant criteria", () => {
    expect(apply('(user.city -eq "Lagos") -or (user.city -startsWith "Lag")')).toBe('(user.city -startsWith "Lag")');
    expect(apply('(user.city -startsWith "Lag") -and (user.city -eq "Lagos")')).toBe('(user.city -eq "Lagos")');
    expect(apply('(user.city -eq "Lagos") -or (user.city -eq "lagos")', 0)).toBe('(user.city -eq "Lagos")');
  });
  it("does not remove when the logic could change", () => {
    const t = entraTips(load('(user.country -eq "NG") -and (user.city -eq "Lagos") -or (user.city -startsWith "Lag")'));
    expect(t.filter((x) => x.fix)).toEqual([]);
  });
  it("is quiet for a clean rule", () => {
    expect(entraTips(load('(user.accountEnabled -eq true) -and (user.department -eq "Sales") -and (user.mail -endsWith "@x.com")'))).toEqual([]);
  });
});
