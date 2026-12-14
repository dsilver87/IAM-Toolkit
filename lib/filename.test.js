import { describe, it, expect } from "vitest";
import { safeName, resolveFileName, numberedFileNames, dateStamp } from "./filename.js";

describe("file names", () => {
  it("removes brackets and spaces", () => {
    expect(safeName("users (1)-updated")).toBe("users-1-updated");
    expect(safeName("my file [x]")).toBe("my-file-x");
  });
  it("uses the typed name, adding .csv once", () => {
    expect(resolveFileName("Library accounts", "saviynt-accounts")).toBe("Library-accounts.csv");
    expect(resolveFileName("accounts.csv", "x")).toBe("accounts.csv");
    expect(resolveFileName("accounts.CSV", "x")).toBe("accounts.csv");
  });
  it("falls back to the generated name when blank or unusable", () => {
    expect(resolveFileName("", "saviynt-users")).toBe("saviynt-users.csv");
    expect(resolveFileName("   ", "saviynt-users")).toBe("saviynt-users.csv");
    expect(resolveFileName("()", "saviynt-users")).toBe("saviynt-users.csv");
  });
  it("numbers split files", () => {
    expect(numberedFileNames("staff", "g", 1)).toEqual(["staff.csv"]);
    expect(numberedFileNames("staff", "g", 3)).toEqual(["staff-1-of-3.csv", "staff-2-of-3.csv", "staff-3-of-3.csv"]);
  });
  it("formats a date stamp", () => { expect(dateStamp(new Date(2026, 11, 14))).toBe("20261214"); });
});
