import { describe, it, expect } from "vitest";
import { naturalCompare, decodeBytes, parseText, mergeParts, baseName, safeName, countBy, sortGroups, applyFilters, rowsFor, buildCsv, countsTable, guessColumns, EXCEL_ROWS, groupTree, sortTree, flattenTree, nodeKey, parentKeys, dedupeRows, columnValues, cleanCombos, mergeCombos, makeCombo, resolveCombo, cleanComboName, MAX_COMBOS } from "./csvmerge.js";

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

describe("sort order", () => {
  const g = countBy([["B", "x"], ["B", "x"], ["B", "y"], ["A", "z"], ["C", "x"], ["C", "x"], ["C", "x"], ["C", "y"]], [0, 1]);
  const lab = (l) => l.map((x) => x.values.join("/"));
  it("sorts by count either way, ties A to Z", () => {
    expect(lab(sortGroups(g, { by: "n", dir: -1 }))).toEqual(["C/x", "B/x", "A/z", "B/y", "C/y"]);
    expect(lab(sortGroups(g, { by: "n", dir: 1 }))).toEqual(["A/z", "B/y", "C/y", "B/x", "C/x"]);
  });
  it("sorts A to Z and Z to A, the other columns following the first", () => {
    expect(lab(sortGroups(g, { by: 0, dir: 1 }))).toEqual(["A/z", "B/x", "B/y", "C/x", "C/y"]);
    expect(lab(sortGroups(g, { by: 0, dir: -1 }))).toEqual(["C/y", "C/x", "B/y", "B/x", "A/z"]);
  });
});

describe("grouped view", () => {
  const g = countBy([["B", "x"], ["B", "x"], ["B", "y"], ["A", "z"], ["C", "x"], ["C", "x"], ["C", "x"], ["C", "y"]], [0, 1]);
  it("totals each heading and lists what is under it, at every level", () => {
    const tree = sortTree(groupTree(g), { by: "n", dir: -1 });
    expect(tree.map((x) => [x.label, x.n, x.children.map((c) => [c.label, c.n])])).toEqual([["C", 4, [["x", 3], ["y", 1]]], ["B", 3, [["x", 2], ["y", 1]]], ["A", 1, [["z", 1]]]]);
    expect(tree.reduce((s, x) => s + x.n, 0)).toBe(8);
  });
  it("sorts headings and the rows under them A to Z, Z to A or by count", () => {
    const az = sortTree(groupTree(g), { by: 0, dir: 1 }); expect(az.map((x) => x.label)).toEqual(["A", "B", "C"]); expect(az[1].children.map((c) => c.label)).toEqual(["x", "y"]);
    const za = sortTree(groupTree(g), { by: 0, dir: -1 }); expect(za.map((x) => x.label)).toEqual(["C", "B", "A"]); expect(za[0].children.map((c) => c.label)).toEqual(["y", "x"]);
    const low = sortTree(groupTree(g), { by: "n", dir: 1 }); expect(low.map((x) => x.label)).toEqual(["A", "B", "C"]); expect(low[2].children.map((c) => c.label)).toEqual(["y", "x"]);
  });
  it("nests three columns deep", () => {
    const g3 = countBy([["E1", "Create", "Done"], ["E1", "Create", "Failed"], ["E1", "Update", "Done"]], [0, 1, 2]), tree = groupTree(g3);
    expect(tree[0].n).toBe(3); expect(tree[0].children.find((c) => c.label === "Create").children.map((c) => c.label).sort()).toEqual(["Done", "Failed"]);
    expect(flattenTree(tree).length).toBe(6);
  });
  it("leaves out what sits under a collapsed heading", () => {
    const tree = sortTree(groupTree(g), { by: 0, dir: 1 });
    expect(flattenTree(tree).length).toBe(8); expect(flattenTree(tree, new Set([nodeKey(["B"])])).map((x) => x.label)).toEqual(["A", "z", "B", "C", "x", "y"]);
    expect(parentKeys(tree).length).toBe(3);
  });
  it("keeps a blank value as its own row", () => { const t = groupTree(countBy([["E1", ""], ["E1", "Create"]], [0, 1])); expect(t[0].children.map((c) => c.label).sort()).toEqual(["", "Create"]); });
  it("adds the heading total to the flat export when asked", () => {
    expect(countsTable(["endpoint", "tasktype"], [0, 1], sortGroups(g, { by: 0, dir: 1 }), { totals: true })).toEqual({ head: ["endpoint", "tasktype", "Count", "endpoint total"], body: [["A", "z", "1", "1"], ["B", "x", "2", "3"], ["B", "y", "1", "3"], ["C", "x", "3", "4"], ["C", "y", "1", "4"]] });
  });
});

describe("duplicates and column values", () => {
  const rows = [["1", "Ann", "x"], ["2", "ann ", "y"], ["1", "Bob", "x"], ["", "Cy", "z"], ["", "Di", "z"], ["3", "ANN", "x"]];
  it("keeps the first row for each value of the chosen column", () => {
    const r = dedupeRows(rows, 0); expect(r.rows.map((x) => x[1])).toEqual(["Ann", "ann ", "Cy", "Di", "ANN"]); expect(r.removed).toBe(1);
  });
  it("ignores case and surrounding spaces, and never treats blanks as duplicates", () => {
    expect(dedupeRows(rows, 1).rows.map((x) => x[0])).toEqual(["1", "1", "", ""]); expect(dedupeRows(rows, 0).rows.filter((x) => x[0] === "").length).toBe(2);
  });
  it("removes whole-row duplicates when no column is chosen", () => {
    const r = dedupeRows([["a", "1"], ["A ", "1"], ["a", "2"]], -1); expect(r.rows).toEqual([["a", "1"], ["a", "2"]]); expect(r.removed).toBe(1);
  });
  it("lists a column's values, skipping blanks, optionally each once", () => {
    expect(columnValues(rows, 1)).toEqual(["Ann", "ann", "Bob", "Cy", "Di", "ANN"]); expect(columnValues(rows, 1, { unique: true })).toEqual(["Ann", "Bob", "Cy", "Di"]);
    expect(columnValues(rows, 0)).toEqual(["1", "2", "1", "3"]);
  });
});

describe("keeping the last duplicate", () => {
  const rows = [["1", "old"], ["2", "x"], ["1", "new"], ["", "b1"], ["", "b2"]];
  it("keeps the last of each, in the original order", () => {
    const r = dedupeRows(rows, 0, { keep: "last" }); expect(r.rows.map((x) => x[1])).toEqual(["x", "new", "b1", "b2"]); expect(r.removed).toBe(1);
    expect(dedupeRows(rows, 0).rows.map((x) => x[1])).toEqual(["old", "x", "b1", "b2"]);
  });
  it("works on whole rows too", () => { expect(dedupeRows([["a", "1"], ["b", "1"], ["A", "1"]], -1, { keep: "last" }).rows).toEqual([["b", "1"], ["A", "1"]]); });
});

describe("saved setups", () => {
  const columns = ["Task ID", "Endpoint Name", "Task Type", "Status"];
  const st = { cols: [1, 2], sort: { by: "n", dir: -1 }, view: "grouped", totals: true, filters: [{ col: 3, op: "is", value: "Failed" }], dedupe: { on: true, col: 0, keep: "last" }, copyCol: 0, copyUnique: true, copySql: true };
  it("keeps the columns, sort, view and total by name, and only what you tick", () => {
    expect(makeCombo("Endpoint × type", st, columns)).toEqual({ name: "Endpoint × type", cols: ["Endpoint Name", "Task Type"], sort: { by: "n", dir: -1 }, view: "grouped", totals: true });
    const all = makeCombo("All", st, columns, { filters: true, dedupe: true, copy: true });
    expect(all.filters).toEqual([{ col: "Status", op: "is", value: "Failed" }]); expect(all.dedupe).toEqual({ on: true, col: "Task ID", keep: "last" }); expect(all.copy).toEqual({ col: "Task ID", unique: true, sql: true });
  });
  it("applies by name when the columns are in a different order or one is missing", () => {
    const c = makeCombo("All", st, columns, { filters: true, dedupe: true, copy: true });
    const r = resolveCombo(c, ["Status", "Task Type", "Endpoint Name", "Task ID", "Comments"]);
    expect(r.cols).toEqual([2, 1]); expect(r.filters).toEqual([{ col: 0, op: "is", value: "Failed" }]); expect(r.dedupe).toEqual({ on: true, col: 3, keep: "last" }); expect(r.copy.col).toBe(3); expect(r.missing).toEqual([]);
    const gone = resolveCombo(c, ["Endpoint Name", "Task Type"]);
    expect(gone.cols).toEqual([0, 1]); expect(gone.filters).toEqual([]); expect(gone.dedupe.on).toBe(false); expect(gone.copy).toBeUndefined(); expect(gone.missing).toEqual(["Status", "Task ID"]);
  });
  it("matches names ignoring case and spaces, and falls back to count order if the sorted column is gone", () => {
    const c = cleanCombos([{ name: "x", cols: ["endpoint name ", "gone"], sort: { by: 1, dir: 1 }, view: "flat", totals: false }])[0];
    const r = resolveCombo(c, ["Endpoint Name"]); expect(r.cols).toEqual([0]); expect(r.sort).toEqual({ by: "n", dir: 1 }); expect(r.missing).toEqual(["gone"]);
  });
  it("cleans what is stored: needs a name and a column, unique names, a limit, and no junk", () => {
    const ok = { name: "A", cols: ["a"], sort: { by: "n", dir: -1 }, view: "grouped", totals: false };
    expect(cleanCombos([ok, { ...ok, name: "a" }, { ...ok, name: "" }, { ...ok, name: "B", cols: [] }, null, "x"]).map((c) => c.name)).toEqual(["A"]);
    expect(cleanCombos([{ ...ok, cols: ["a", "b", "c", "d"], view: "weird", sort: { by: 9, dir: 5 }, filters: [{ col: "a", op: "evil", value: "v" }, { col: "a", op: "is", value: "v" }] }])[0]).toMatchObject({ cols: ["a", "b", "c"], view: "grouped", sort: { by: "n", dir: -1 }, filters: [{ col: "a", op: "is", value: "v" }] });
    expect(cleanCombos(Array.from({ length: 30 }, (_, i) => ({ ...ok, name: "n" + i }))).length).toBe(MAX_COMBOS);
    expect(cleanComboName("  a   b ")).toBe("a b"); expect(cleanCombos("nope")).toEqual([]);
  });
  it("merges imported setups by name up to the limit", () => {
    const a = { name: "A", cols: ["a"], sort: { by: "n", dir: -1 }, view: "grouped", totals: false };
    const m = mergeCombos([a], [{ ...a, name: "a", cols: ["z"] }, { ...a, name: "B" }]); expect(m.list.map((c) => c.name)).toEqual(["A", "B"]); expect(m.added).toBe(1);
  });
});
