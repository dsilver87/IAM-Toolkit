import { describe, it, expect } from "vitest";
import { parseCsv, toCsv, gridToTable, rowMode, checkTable, isoToUs, usToIso, fillColumn, addUsernames, matchHeader, looksLikeHeaderRow, tidyHeaders, dateReport, mergeTables, parseColumnList } from "./csv.js";

describe("csv", () => {
  it("parses quotes, commas, newlines and BOM", () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n"line\nbreak",z\r\n')).toEqual([["a", "b"], ["x, y", 'say "hi"'], ["line\nbreak", "z"]]);
  });
  it("detects tab-separated Excel paste", () => { expect(parseCsv("a\tb\n1\t2")).toEqual([["a", "b"], ["1", "2"]]); });
  it("keeps empty cells and trailing empties", () => { expect(parseCsv("a,b,c\n1,,\n")).toEqual([["a", "b", "c"], ["1", "", ""]]); });
  it("builds csv with quoting and line endings, round-trips", () => {
    const cols = ["username", "title"], rows = [["jdoe", 'Head, "Dept"'], ["", "a\nb"]];
    const out = toCsv(cols, rows);
    expect(out).toBe('username,title\r\njdoe,"Head, ""Dept"""\r\n,"a\nb"\r\n');
    expect(gridToTable(parseCsv(out))).toEqual({ columns: cols, rows });
    expect(toCsv(["a"], [["1"]], { eol: "\n", bom: true })).toBe("﻿a\n1\n");
  });
  it("dates: yyyy-mm-dd in the grid, mm/dd/yyyy in the file, and back on import", () => {
    expect(isoToUs("2026-12-31")).toBe("12/31/2026");
    expect(isoToUs("31/12/2026")).toBe("31/12/2026");
    expect(usToIso("12/31/2026")).toBe("2026-12-31");
    expect(toCsv(["username", "enddate", "title"], [["jdoe", "2026-12-31", "2026-12-31"]])).toBe("username,enddate,title\r\njdoe,12/31/2026,2026-12-31\r\n");
    expect(gridToTable(parseCsv("username,enddate\njdoe,12/31/2026\n")).rows).toEqual([["jdoe", "2026-12-31"]]);
    expect(toCsv(["enddate"], [[""]])).toBe("enddate\r\n"); // blank rows are left out
  });
  it("fill column: all rows or only empty cells", () => {
    const rows = [["a", ""], ["b", "x"], ["c", " "]];
    expect(fillColumn(rows, 1, "Student")).toEqual([["a", "Student"], ["b", "Student"], ["c", "Student"]]);
    expect(fillColumn(rows, 1, "Student", true)).toEqual([["a", "Student"], ["b", "x"], ["c", "Student"]]);
    expect(rows[0][1]).toBe("");
  });
  it("paste usernames: adds column, replaces the empty starter row, skips duplicates and blanks", () => {
    const r = addUsernames(["enddate"], [[""]], "jdoe\n\n  asmith \nJDOE\n");
    expect(r.columns).toEqual(["username", "enddate"]);
    expect(r.rows).toEqual([["jdoe", ""], ["asmith", ""]]);
    expect([r.added, r.skipped]).toEqual([2, 1]);
    const r2 = addUsernames(["username", "title"], [["jdoe", "x"]], "jdoe\nbob");
    expect(r2.rows).toEqual([["jdoe", "x"], ["bob", ""]]);
    expect(addUsernames(["username"], [[""]], "").rows).toEqual([[""]]);
  });
  it("matches headers: exact, case, suggestion, unknown", () => {
    expect(matchHeader("firstname")).toEqual({ status: "exact", to: "firstname" });
    expect(matchHeader("Email")).toEqual({ status: "case", to: "email" });
    expect(matchHeader("employeetype")).toEqual({ status: "case", to: "employeeType" });
    expect(matchHeader("First Name")).toEqual({ status: "suggest", to: "firstname" });
    expect(matchHeader("Employee Type")).toEqual({ status: "suggest", to: "employeeType" });
    expect(matchHeader("End Date")).toEqual({ status: "suggest", to: "enddate" });
    expect(matchHeader("Email Address").to).toBe("email");
    expect(matchHeader("custom_property_14").to).toBe("customproperty14");
    expect(matchHeader("foo").status).toBe("unknown");
    expect(matchHeader("Job Title").status).toBe("unknown");
    expect(matchHeader("Employee Number").status).toBe("unknown");
  });
  it("detects a pasted header row but not data", () => {
    expect(looksLikeHeaderRow(["username", "First Name", "enddate"])).toBe(true);
    expect(looksLikeHeaderRow(["username", "foo", "bar"])).toBe(false);
    expect(looksLikeHeaderRow(["jdoe", "Jane", "2026-12-31"])).toBe(false);
    expect(looksLikeHeaderRow(["jdoe@x.com", "username"])).toBe(false);
    expect(looksLikeHeaderRow(["Email", "foo"])).toBe(true);
  });
  it("tidies headers", () => {
    const r = tidyHeaders(["Email", "First Name", "foo", "username"]);
    expect(r.columns).toEqual(["email", "First Name", "foo", "username"]);
    expect(r.fixed).toEqual([{ from: "Email", to: "email" }]);
    expect(r.suggest).toEqual([{ from: "First Name", to: "firstname" }]);
    expect(r.unknown).toEqual(["foo"]);
  });
  it("row mode follows the username rule", () => {
    expect(rowMode(["username", "title"], ["jdoe", "x"])).toBe("update");
    expect(rowMode(["username", "title"], ["  ", "x"])).toBe("create");
    expect(rowMode(["title"], ["x"])).toBe("create");
  });
  it("checks: mix of update/create, duplicates, dates, spaces, case, encrypted", () => {
    const cols = ["username", "enddate", "Email", "encryptedCp1", "foo"];
    const rows = [["jdoe", "2026-12-31", "a@x", "s", ""], ["JDOE", "31/12/2026", "b@x", "", ""], ["", "2026-02-30", " c@x", "", ""]];
    const r = checkTable(cols, rows);
    expect(r.counts).toEqual({ update: 2, create: 1 });
    const text = r.issues.map((i) => i.text).join("\n");
    expect(text).toMatch(/2 rows with a username \(update, or create if it doesn't exist yet\), 1 without/);
    expect(text).toMatch(/Duplicate username "JDOE"/);
    expect(text).toMatch(/enddate: "31\/12\/2026"/);
    expect(text).toMatch(/enddate: "2026-02-30"/);
    expect(text).toMatch(/leading or trailing space/);
    expect(text).toMatch(/should be written "email"/);
    expect(text).toMatch(/encryptedCp1 is an encrypted/);
    expect(text).toMatch(/"foo" isn't in the Saviynt attribute list/);
    expect(r.issues.find((i) => /"foo"/.test(i.text)).level).toBe("warn");
    expect(text).toMatch(/created without firstname, lastname \(no such column\)/);
  });
  it("warns when no row has a username, and when there is no username column", () => {
    expect(checkTable(["username", "email"], [["", "a@x"]]).issues.some((i) => i.level === "warn" && /No row has a username/.test(i.text))).toBe(true);
    expect(checkTable(["email"], [["a@x"]]).issues.some((i) => /No username column/.test(i.text))).toBe(true);
  });
  it("flags empty rows and bad column names", () => {
    expect(checkTable(["username", "username"], [["", ""], ["a", "b"]]).issues.map((i) => i.text).join()).toMatch(/more than once[\s\S]*empty|empty[\s\S]*more than once/);
    expect(checkTable([], []).issues[0].text).toMatch(/No columns/);
  });
});

describe("empty tables stay quiet", () => {
  it("a fresh, untouched table has no row warnings and no blank output rows", () => {
    const r = checkTable(["username", "enddate"], [["", ""]]);
    expect(r.issues.map((i) => i.text).join()).not.toMatch(/empty|username|create/i);
    expect(toCsv(["username", "enddate"], [["", ""]], { eol: "\n" })).toBe("username,enddate\n");
  });
  it("an empty row among real ones is flagged and left out of the file", () => {
    const rows = [["jdoe", ""], ["", ""]];
    expect(checkTable(["username", "enddate"], rows).issues.some((i) => /left out/.test(i.text) && i.row === 1)).toBe(true);
    expect(toCsv(["username", "enddate"], rows, { eol: "\n" })).toBe("username,enddate\njdoe,\n");
  });
});

describe("importing dates and merging", () => {
  it("recognises date columns by their tidied name and pads unpadded dates", () => {
    expect(gridToTable(parseCsv("USERNAME,ENDDATE\nu1,1/9/2026\n")).rows).toEqual([["u1", "2026-01-09"]]);
  });
  it("reads slash dates as dd/mm/yyyy on request", () => {
    expect(gridToTable(parseCsv("username,enddate\nu1,01/09/2026\n"), "mdy").rows[0][1]).toBe("2026-01-09");
    expect(gridToTable(parseCsv("username,enddate\nu1,01/09/2026\n"), "dmy").rows[0][1]).toBe("2026-09-01");
    expect(usToIso("25/12/2026", "dmy")).toBe("2026-12-25");
  });
  it("reports how many dates could be read either way", () => {
    const r = dateReport(parseCsv("username,enddate\na,01/09/2026\nb,12/31/2026\nc,03/03/2026\n"));
    expect(r.count).toBe(3); expect(r.ambiguous).toBe(1); expect(r.example.raw).toBe("01/09/2026");
    expect(dateReport(parseCsv("username,name\na,b\n")).count).toBe(0);
  });
  it("adds rows by column name, appending columns the table lacks and dropping blank rows", () => {
    const m = mergeTables(["username", "enddate"], [["a", "2026-01-01"], ["", ""]], { columns: ["ENDDATE", "email", "username"], rows: [["2026-02-02", "b@x", "b"]] });
    expect(m.columns).toEqual(["username", "enddate", "email"]);
    expect(m.rows).toEqual([["a", "2026-01-01", ""], ["b", "2026-02-02", "b@x"]]);
    expect(m.addedColumns).toEqual(["email"]);
  });
});

describe("addUsernames with default values", () => {
  it("new rows start from the fill values, and a row holding only fill values counts as untouched", () => {
    const fill = ["", "2027-02-13", "Rehire"];
    const r = addUsernames(["username", "enddate", "customproperty65"], [["", "2027-02-13", "Rehire"]], "a\nb", fill);
    expect(r.rows).toEqual([["a", "2027-02-13", "Rehire"], ["b", "2027-02-13", "Rehire"]]);
  });
  it("adding the username column shifts the fill values with it", () => {
    const r = addUsernames(["enddate"], [[""]], "a", ["2027-02-13"]);
    expect(r.columns).toEqual(["username", "enddate"]);
    expect(r.rows).toEqual([["a", "2027-02-13"]]);
  });
  it("without fill values it behaves as before", () => {
    expect(addUsernames(["username", "enddate"], [["", ""]], "a").rows).toEqual([["a", ""]]);
  });
});

describe("parseColumnList", () => {
  const A = ["username", "statuskey", "enddate", "comments", "customproperty6", "customproperty60", "customproperty65"];
  it("splits a pasted header row into separate columns", () => {
    expect(parseColumnList("username,statuskey,enddate,comments,customproperty60,customproperty65", [], A).add).toEqual(["username", "statuskey", "enddate", "comments", "customproperty60", "customproperty65"]);
  });
  it("skips columns already in the table and repeats within the paste", () => {
    const r = parseColumnList("username, enddate, ENDDATE, comments", ["username"], A);
    expect(r.add).toEqual(["enddate", "comments"]); expect(r.dupes).toEqual(["username", "enddate"]);
  });
  it("doesn't add names that aren't Saviynt attributes", () => {
    const r = parseColumnList("username,nonsense,Comments", [], A);
    expect(r.add).toEqual(["username", "comments"]); expect(r.unknown).toEqual(["nonsense"]);
  });
  it("a short query counts only when it finds exactly one attribute", () => {
    expect(parseColumnList("65", [], A).add).toEqual(["customproperty65"]);
    expect(parseColumnList("6", [], A).unknown).toEqual(["6"]);
  });
  it("accepts tabs, semicolons, new lines and quotes", () => {
    expect(parseColumnList('"username"\tenddate;comments\nstatuskey', [], A).add).toEqual(["username", "enddate", "comments", "statuskey"]);
  });
});

describe("checkTable quietNoUsername", () => {
  it("keeps the no-username warning unless asked to be quiet", () => {
    const cols = ["username", "enddate"], rows = [["", "2027-02-13"]];
    expect(checkTable(cols, rows).issues.some((i) => /No row has a username/.test(i.text))).toBe(true);
    expect(checkTable(cols, rows, { quietNoUsername: true }).issues.some((i) => /No row has a username/.test(i.text))).toBe(false);
  });
});
