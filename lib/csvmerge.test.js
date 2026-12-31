import { describe, it, expect } from "vitest";
import { naturalCompare, decodeBytes, parseText, mergeParts, baseName, safeName, countBy, sortGroups, applyFilters, rowsFor, buildCsv, countsTable, guessColumns, EXCEL_ROWS } from "./csvmerge.js";

const part = (name, text, extra = {}) => ({ name, text, ...extra });
const H = "endpoint,tasktype,status";

describe("order and decoding", () => {
  it("sorts part 2 before part 10", () => { expect(["p10.csv", "p2.csv", "p1.csv"].sort(naturalCompare)).toEqual(["p1.csv", "p2.csv", "p10.csv"]); });
  it("reads a BOM and the line ending", () => {
    const d = decodeBytes(new TextEncoder().encode("\uFEFFa,b\r\n1,2\r\n")); expect(d.bom).toBe(true); expect(d.eol).toBe("\r\n");
    expect(decodeBytes(new TextEncoder().encode("a,b\n1,2\n")).eol).toBe("\n");
  });
  it("reads UTF-16", () => {
    const s = "a,b\n1,2\n", u = new Uint8Array(2 + s.length * 2); u[0] = 0xff; u[1] = 0xfe; for (let i = 0; i < s.length; i++) u[2 + i * 2] = s.charCodeAt(i);
    expect(parseText(decodeBytes(u).text)).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("parses quote-free and quoted text the same way", () => {
    expect(parseText("a,b\r\n1,2\r\n\r\n3,4")).toEqual([["a", "b"], ["1", "2"], ["3", "4"]]);
    expect(parseText('a,b\n"x, y","he said ""hi"""\n"line\nbreak",2')).toEqual([["a", "b"], ["x, y", 'he said "hi"'], ["line\nbreak", "2"]]);
  });
});

describe("mergeParts", () => {
  it("keeps one header and stacks the rows of every part", () => {
    const m = mergeParts([part("a", `${H}\nE1,Create,Done\nE2,Update,Done`), part("b", `${H}\nE1,Create,Failed`), part("c", `${H}\nE3,Delete,Done\nE3,Delete,Done`)]);
    expect(m.columns).toEqual(["endpoint", "tasktype", "status"]); expect(m.rows.length).toBe(5);
    expect(m.parts.map((p) => p.rows)).toEqual([2, 1, 2]); expect(m.parts.every((p) => p.repeated)).toBe(true);
  });
  it("matches columns by name when a part has them in another order", () => {
    const m = mergeParts([part("a", `${H}\nE1,Create,Done`), part("b", "status,Endpoint,tasktype\nFailed,E2,Update")]);
    expect(m.rows).toEqual([["E1", "Create", "Done"], ["E2", "Update", "Failed"]]); expect(m.parts[1].repeated).toBe(false); expect(m.parts[1].added).toEqual([]);
  });
  it("adds a column only some parts have, and blanks the rest", () => {
    const m = mergeParts([part("a", `${H}\nE1,Create,Done`), part("b", `${H},note\nE2,Update,Done,hi`), part("c", `${H}\nE3,Delete,Done`)]);
    expect(m.columns).toEqual(["endpoint", "tasktype", "status", "note"]);
    expect(m.rows).toEqual([["E1", "Create", "Done", ""], ["E2", "Update", "Done", "hi"], ["E3", "Delete", "Done", ""]]);
    expect(m.parts[1].added).toEqual(["note"]); expect(m.parts[2].missing).toEqual(["note"]);
  });
  it("pads or trims ragged rows and counts them", () => {
    const m = mergeParts([part("a", `${H}\nE1,Create\nE2,Update,Done,extra`)]);
    expect(m.rows).toEqual([["E1", "Create", ""], ["E2", "Update", "Done"]]); expect(m.parts[0].ragged).toBe(2);
  });
  it("copes with an empty part and remembers the first part's BOM and line ending", () => {
    const m = mergeParts([part("a", `${H}\nE1,Create,Done`, { bom: true, eol: "\n" }), part("b", "")]);
    expect(m.rows.length).toBe(1); expect(m.bom).toBe(true); expect(m.eol).toBe("\n"); expect(m.parts[1].empty).toBe(true);
  });
  it("leaves values untouched (IDs, dates, leading zeros)", () => {
    const m = mergeParts([part("a", "id,when\n00123,02/03/2026 10:00\n1E5,2026-12-01")]); expect(m.rows).toEqual([["00123", "02/03/2026 10:00"], ["1E5", "2026-12-01"]]);
  });
});

describe("counts and filters", () => {
  const rows = [["E1", "Create", "Done"], ["E1", "Create", "Failed"], ["E1", "Update", "Done"], ["E2", "Create", "Done"], ["E2", "", "Done"], ["e2 ", "Create", "Done"]];
  it("counts a combination of columns, biggest first", () => {
    const g = countBy(rows, [0, 1]);
    expect(g.map((x) => [...x.values, x.n])).toEqual([["E1", "Create", 2], ["E1", "Update", 1], ["E2", "", 1], ["E2", "Create", 1], ["e2", "Create", 1]]);
    expect(g[0]).toMatchObject({ values: ["E1", "Create"], n: 2 }); expect(g.reduce((s, x) => s + x.n, 0)).toBe(rows.length);
  });
  it("counts one column, and groups a blank", () => { const g = countBy(rows, [1]); expect(g.find((x) => x.values[0] === "")?.n).toBe(1); expect(g[0].values).toEqual(["Create"]); expect(g[0].n).toBe(4); });
  it("sorts by a grouped column in natural order", () => {
    const g = sortGroups(countBy([["E10"], ["E2"], ["E2"]], [0]), { by: 0, dir: 1 }); expect(g.map((x) => x.values[0])).toEqual(["E2", "E10"]);
  });
  it("filters by is, is not, contains, blank, ignoring case", () => {
    expect(applyFilters(rows, [{ col: 0, op: "is", value: "e1" }]).length).toBe(3);
    expect(applyFilters(rows, [{ col: 0, op: "isnot", value: "E1" }]).length).toBe(3);
    expect(applyFilters(rows, [{ col: 2, op: "contains", value: "fail" }]).length).toBe(1);
    expect(applyFilters(rows, [{ col: 1, op: "blank" }]).length).toBe(1); expect(applyFilters(rows, [{ col: 1, op: "notblank" }]).length).toBe(5);
    expect(applyFilters(rows, [{ col: 0, op: "is", value: "E1" }, { col: 1, op: "is", value: "Create" }]).length).toBe(2);
  });
  it("ignores a filter that has no value yet", () => { expect(applyFilters(rows, [{ col: 0, op: "is", value: "" }, { col: -1, op: "is", value: "x" }]).length).toBe(rows.length); });
  it("finds the rows behind a count", () => { expect(rowsFor(rows, [0, 1], ["E1", "Create"]).length).toBe(2); expect(rowsFor(rows, [1], [""]).length).toBe(1); });
});

describe("output", () => {
  it("quotes only what needs it and round-trips", () => {
    const cols = ["a", "b"], r = [["x, y", 'he said "hi"'], ["line\nbreak", " pad"], ["plain", ""]];
    const csv = buildCsv(cols, r, { eol: "\n" }); expect(csv).toBe('a,b\n"x, y","he said ""hi"""\n"line\nbreak"," pad"\nplain,\n');
    expect(parseText(csv)).toEqual([cols, ...r]);
  });
  it("uses the line ending and BOM it is given", () => { expect(buildCsv(["a"], [["1"]], { eol: "\r\n", bom: true })).toBe("\uFEFFa\r\n1\r\n"); });
  it("makes the counts table with a Count column, and a paste-friendly version", () => {
    const g = countBy([["E1", "Create"], ["E1", "Create"], ["E2", "Update"]], [0, 1]);
    expect(countsTable(["endpoint", "tasktype"], [0, 1], g)).toEqual({ head: ["endpoint", "tasktype", "Count"], body: [["E1", "Create", "2"], ["E2", "Update", "1"]] });
    expect(countsTable(["endpoint", "tasktype"], [0, 1], g, { tab: true })).toBe("endpoint\ttasktype\tCount\nE1\tCreate\t2\nE2\tUpdate\t1");
  });
});

describe("names and guesses", () => {
  it("drops the part number from the file name", () => {
    expect(baseName(["Task_export_part2.csv", "Task_export_part1.csv"])).toBe("Task_export"); expect(baseName(["Export (3).csv", "Export (1).csv"])).toBe("Export");
    expect(baseName(["tasks 1.csv"])).toBe("tasks"); expect(baseName([])).toBe("merged"); expect(baseName(["1.csv"])).toBe("merged");
  });
  it("makes a safe file name", () => { expect(safeName("AD/Entra: Create*")).toBe("AD-Entra- Create"); expect(safeName("   ")).toBe("rows"); expect(safeName("x".repeat(90)).length).toBe(60); });
  it("guesses the endpoint and task type columns", () => {
    expect(guessColumns(["Task ID", "Endpoint Name", "Task Type", "Status"])).toEqual([1, 2]); expect(guessColumns(["id", "endpoint", "tasktype"])).toEqual([1, 2]);
    expect(guessColumns(["a", "b"])).toEqual([]); expect(guessColumns(["EndpointName", "x"])).toEqual([0]);
  });
  it("knows Excel's row limit", () => { expect(EXCEL_ROWS).toBe(1048575); });
});
