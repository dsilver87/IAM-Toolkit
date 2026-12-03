import { describe, it, expect } from "vitest";
import { parseMembers, analyze, buildCsv, splitList, fileName, MEMBER_HEADER, classify } from "./groupcsv.js";

describe("groupcsv", () => {
  it("classifies upns and guids", () => {
    expect(classify("a@b.com")).toBe("upn"); expect(classify("9832aad8-e4fe-496b-a604-95c6ef01ae75")).toBe("id"); expect(classify("dan@example")).toBe("bad"); expect(classify("Jane Smith")).toBe("bad");
  });
  it("reads a pasted column, trimming blanks and the template example row", () => {
    expect(parseMembers("a@b.com\r\n\r\n  c@d.com \nExample: 9832aad8-e4fe-496b-a604-95c6eF01ae75")).toEqual(["a@b.com", "c@d.com"]);
  });
  it("reads lists separated by commas or semicolons", () => { expect(parseMembers("a@b.com; c@d.com,e@f.com")).toEqual(["a@b.com", "c@d.com", "e@f.com"]); });
  it("skips the Entra header row", () => { expect(parseMembers(MEMBER_HEADER + "\r\na@b.com")).toEqual(["a@b.com"]); });
  it("takes the userPrincipalName column from a members export", () => {
    expect(parseMembers("name,userPrincipalName,id\nJane,jane@example.edu.au,9832aad8-e4fe-496b-a604-95c6ef01ae75")).toEqual(["jane@example.edu.au"]);
  });
  it("de-duplicates case-insensitively and reports invalid entries", () => {
    const r = analyze("Jane@example.edu.au\njane@EXAMPLE.edu.au\ndan@example\nsam@example.edu.au");
    expect(r.valid).toEqual(["Jane@example.edu.au", "sam@example.edu.au"]); expect(r.dups).toBe(1); expect(r.invalid).toEqual(["dan@example"]);
  });
  it("builds the template layout with CRLF and no trailing newline", () => { expect(buildCsv(["a@b.com", "c@d.com"])).toBe(MEMBER_HEADER + "\r\na@b.com\r\nc@d.com"); });
  it("splits into batches", () => {
    expect(splitList(["1", "2", "3", "4", "5"], 2)).toEqual([["1", "2"], ["3", "4", "5"]]); expect(splitList(["1", "2", "3", "4", "5", "6"], 4)).toEqual([["1", "2", "3", "4"], ["5", "6"]]); expect(splitList(["1", "2", "3", "4", "5"], 3)).toEqual([["1", "2", "3"], ["4", "5"]]); expect(splitList(["1", "2", "3", "4", "5", "6", "7"], 3)).toEqual([["1", "2", "3"], ["4", "5", "6", "7"]]); expect(splitList(["1", "2"], 0)).toEqual([["1", "2"]]); expect(splitList(["1", "2"], 5)).toEqual([["1", "2"]]);
  });
  it("names files", () => {
    expect(fileName("Library staff", "add", 1, 1)).toBe("library-staff-add-members.csv");
    expect(fileName("", "remove", 2, 3)).toBe("remove-members-2-of-3.csv");
  });
});
