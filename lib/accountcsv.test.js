import { describe, it, expect } from "vitest";
import { entKey, headerFor, keyFor, parseAccountGrid, checkAccounts, buildAccountCsv, addUsernameRows, generatedFileName, sortColumns } from "./accountcsv.js";

const cols = ["username", "accountname", "endpoint", "status"];
const EXAMPLE = "ACCOUNT NAME,ENDPOINT NAME,STATUS,Groups,Roles,CUSTOM PROPERTY1,CUSTOM PROPERTY2,CUSTOM PROPERTY3,CUSTOM PROPERTY4,CUSTOM PROPERTY5\nrobert,dummysystem,1,group1,role1,cp1,cp2,cp3,cp4,cp5\nsteve,dummysystem,1,group1,role2,cp1,cp2,cp3,cp4,cp5\n";
describe("account import csv", () => {
  it("writes headers in either style", () => {
    expect(headerFor("username")).toBe("USER NAME");
    expect(headerFor("username", "compact")).toBe("USERNAME");
    expect(headerFor("endpoint")).toBe("ENDPOINT NAME");
    expect(headerFor("endpoint", "compact")).toBe("ENDPOINTNAME");
    expect(headerFor("customproperty24")).toBe("CUSTOM PROPERTY24");
    expect(headerFor("customproperty24", "compact")).toBe("CUSTOMPROPERTY24");
    expect(headerFor(entKey("Groups"))).toBe("Groups");
  });
  it("recognises headers however they are written", () => {
    expect(keyFor("User Name")).toBe("username");
    expect(keyFor("ACCOUNTNAME")).toBe("accountname");
    expect(keyFor("endpointname")).toBe("endpoint");
    expect(keyFor("Owner Rank")).toBe("ownerrank");
    expect(keyFor("custom property 3")).toBe("customproperty3");
    expect(keyFor("favourite colour")).toBe(null);
    expect(keyFor("ENDPOINT NAME")).toBe("endpoint");
    expect(keyFor("CUSTOM PROPERTY1")).toBe("customproperty1");
  });
  it("parses a grid, orders columns and lists unknown headers", () => {
    const g = [["Endpoint", "Account Name", "Colour", "User Name", "Status"], ["AD", "jane", "red", "jane", "1"], ["", "", "", "", ""]];
    const r = parseAccountGrid(g);
    expect(r.rows).toEqual([["jane", "jane", "AD", "1", "red"]]);
    expect(r.columns).toEqual(["username", "accountname", "endpoint", "status", "ent:Colour"]);
    expect(r.entitlements).toEqual(["Colour"]);
  });
  it("round-trips a real Saviynt example file exactly", () => {
    const grid = EXAMPLE.trim().split("\n").map((l) => l.split(","));
    const r = parseAccountGrid(grid);
    expect(r.columns).toEqual(["accountname", "endpoint", "status", "ent:Groups", "ent:Roles", "customproperty1", "customproperty2", "customproperty3", "customproperty4", "customproperty5"]);
    expect(buildAccountCsv(r.columns, r.rows, { eol: "\n" })).toBe(EXAMPLE);
    expect(checkAccounts(r.columns, r.rows).issues).toEqual([]);
  });
  it("flags missing endpoint, status and bad values", () => {
    const res = checkAccounts(cols, [["jane", "jane", "", "7"], ["", "", "", ""]]);
    const t = res.issues.map((i) => i.text).join("|");
    expect(res.used).toBe(1);
    expect(t).toMatch(/Endpoint is empty/);
    expect(t).toMatch(/Status "7"/);
    expect(res.bad).toBe(2);
  });
  it("accepts named statuses regardless of case and valid owner columns", () => {
    const c = [...cols, "ownertype", "owneruser", "ownerrank", "operation"];
    const res = checkAccounts(c, [["", "svc-app", "App1", "manually suspended", "User", "rvartak", "1", "add"]]);
    expect(res.issues).toEqual([]);
  });
  it("flags owner problems and duplicates", () => {
    const c = [...cols, "ownertype", "ownerrank", "operation"];
    const res = checkAccounts(c, [["a", "a", "AD", "1", "Team", "9", "remove"], ["a", "a", "AD", "1", "", "", ""]]);
    const t = res.issues.map((i) => i.text).join("|");
    expect(t).toMatch(/Owner type/); expect(t).toMatch(/Owner rank/); expect(t).toMatch(/Operation/); expect(t).toMatch(/Same endpoint and account name as row 1/);
  });
  it("warns when there is no user or owner", () => {
    expect(checkAccounts(cols, [["", "svc", "AD", "1"]]).issues.map((i) => i.level)).toEqual(["warn"]);
  });
  it("builds the CSV, skipping empty rows and quoting commas", () => {
    const csv = buildAccountCsv(cols, [["jane", "jane", "AD", "1"], ["", "", "", ""], ["bob", "Smith, Bob", "AD", "2"]], { eol: "\n" });
    expect(csv).toBe('USER NAME,ACCOUNT NAME,ENDPOINT NAME,STATUS\njane,jane,AD,1\nbob,"Smith, Bob",AD,2\n');
    expect(buildAccountCsv(cols, [["a", "a", "AD", "1"]], { style: "compact", eol: "\n" }).split("\n")[0]).toBe("USERNAME,ACCOUNTNAME,ENDPOINTNAME,STATUS");
  });
  it("adds a row per user name, skipping duplicates and blank lines", () => {
    const r = addUsernameRows(cols, [["", "", "", ""]], "jane\n\nbob\nJANE\n");
    expect(r.added).toBe(2); expect(r.skipped).toBe(1);
    expect(r.rows).toEqual([["jane", "jane", "", ""], ["bob", "bob", "", ""]]);
  });
  it("keeps existing real rows when adding usernames, and adds missing columns", () => {
    const r = addUsernameRows(["endpoint"], [["AD"]], "jane", { sameAccountName: true });
    expect(r.columns).toEqual(["username", "accountname", "endpoint"]);
    expect(r.rows).toEqual([["", "", "AD"], ["jane", "jane", ""]]);
  });
  it("names the file from the endpoint and date", () => {
    const d = new Date(2026, 11, 14);
    expect(generatedFileName(cols, [["a", "a", "Entra ID", "1"], ["b", "b", "entra id", "1"]], d)).toBe("saviynt-accounts-entra-id-20261214");
    expect(generatedFileName(cols, [["a", "a", "AD", "1"], ["b", "b", "LDAP", "1"]], d)).toBe("saviynt-accounts-20261214");
  });
  it("sorts columns into the standard order", () => { expect(sortColumns(["customproperty2", "ent:Roles", "status", "username", "ent:Groups", "customproperty1"])).toEqual(["username", "status", "ent:Roles", "ent:Groups", "customproperty1", "customproperty2"]); });
});
