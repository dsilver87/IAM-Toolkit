import { describe, it, expect } from "vitest";
import { SECTIONS, parseImport, mergeEntries, validate, toEntry, fromSaved, endpointRank, normTags, normBinds, parseTable, tableEntry, validateTable, customSection, mine, parseImportCols, readEntry, normCols, duplicateKeys, sharesKey, exportTableCsv, tableFields, missingFrom } from "./reference.js";
const ep = SECTIONS[0], cp = customSection({ id: "cp", title: "Custom properties", cprops: true });
describe("reference tables", () => {
  it("round-trips an entry through the saved-items shape", () => { const s = toEntry(ep.kind, { name: " Entra ID ", key: "12", note: "x" }); expect(s.name).toBe("Entra ID"); expect(fromSaved(s)).toEqual({ name: "Entra ID", key: "12", system: "", tags: [], t: "", cells: null, note: "x" }); });
  it("imports a header named after the table's own columns, key optional", () => {
    const et = SECTIONS.find((x) => x.id === "employeetypes");
    const r = parseImport("Employee type,Note\nVendor,Account for a company rep\nHDR,Student", et);
    expect(r).toEqual([{ name: "Vendor", key: "", system: "", tags: [], note: "Account for a company rep" }, { name: "HDR", key: "", system: "", tags: [], note: "Student" }]);
    expect(parseImport("Employee type,Key,Note\nA,1,n", et)[0]).toMatchObject({ name: "A", key: "", note: "n" });
    expect(parseImport("Vendor,External rep\nHDR,Student", et)).toEqual([{ name: "Vendor", key: "", system: "", tags: [], note: "External rep" }, { name: "HDR", key: "", system: "", tags: [], note: "Student" }]);
    expect(parseImport("Name,Note\nA,x", ep)[0]).toMatchObject({ name: "Name", key: "Note" });
    expect(mergeEntries([], ep, [{ name: "", key: "1" }, { name: "A", key: "x y" }]).problems.length).toBe(2);
  });
  it("validates", () => {
    expect(validate(ep, { name: "", key: "1" })).toMatch(/name/); expect(validate(ep, { name: "A", key: "" })).toMatch(/key/);
    expect(validate(ep, { name: "a", key: "1" }, [{ name: "A", key: "2" }])).toMatch(/already/);
    expect(validate(cp, { name: "Rehire", key: "65" })).toBe("ok"); expect(validate(cp, { name: "x", key: "abc" })).toMatch(/number/);
    expect(validate(cp, { name: "x", key: "65" }, [{ name: "y", key: "65" }])).toMatch(/already/);
  });
  it("parses imports with or without a header, comma or tab", () => {
    expect(parseImport("name,key\nEntra ID,12\nAD,7")).toEqual([{ name: "Entra ID", key: "12", system: "", tags: [], note: "" }, { name: "AD", key: "7", system: "", tags: [], note: "" }]);
    expect(parseImport("Entra ID\t12\tcloud")).toEqual([{ name: "Entra ID", key: "12", system: "", tags: [], note: "cloud" }]);
    expect(parseImport("ENDPOINTNAME,ENDPOINTKEY\nX,3")).toEqual([{ name: "X", key: "3", system: "", tags: [], note: "" }]);
    expect(parseImport("name,key,security system,note\nA,1,Entra,hi", ep)).toEqual([{ name: "A", key: "1", system: "Entra", tags: [], note: "hi" }]);
    expect(parseImport("A\t1\tEntra\thi", ep)).toEqual([{ name: "A", key: "1", system: "Entra", tags: [], note: "hi" }]);
    expect(parseImport("  ")).toEqual([]);
  });
  it("merges: updates the same name, adds new, skips invalid", () => {
    const saved = [toEntry(ep.kind, { name: "Entra ID", key: "12" })];
    const r = mergeEntries(saved, ep, [{ name: "entra id", key: "13" }, { name: "AD", key: "7" }, { name: "", key: "1" }]);
    expect([r.added, r.updated, r.skipped]).toEqual([1, 1, 1]); expect(fromSaved(r.list[0]).key).toBe("13");
  });
  it("normalises tags and imports them", () => {
    expect(normTags(" Prod, prod ; Staff|x ")).toEqual(["Prod", "Staff", "x"]);
    expect(fromSaved(toEntry(ep.kind, { name: "A", key: "1", tags: "a, b" })).tags).toEqual(["a", "b"]);
    expect(parseImport("name,key,tags\nA,1,prod;staff", ep)[0].tags).toEqual(["prod", "staff"]);
    expect(validate(ep, { name: "A", key: "1", tags: "x".repeat(31) })).toMatch(/30/);
    const saved = [toEntry(ep.kind, { name: "A", key: "1", system: "S", tags: "keep" })];
    const r = mergeEntries(saved, ep, [{ name: "A", key: "2", system: "", tags: [] }]); expect(fromSaved(r.list[0])).toMatchObject({ key: "2", system: "S", tags: ["keep"] });
  });
  it("employee types allow a blank key", () => { const et = SECTIONS.find((x) => x.id === "employeetypes"); expect(validate(et, { name: "Staff", key: "" })).toBe("ok"); expect(validate(et, { name: "Staff", key: "!!" })).toMatch(/key/); });
  it("custom tables: headings, tags and the custom property labels flavour", () => {
    const t = customSection({ id: "d", title: "Depts", binds: [], heads: { name: "Department", key: "Code", note: "" } });
    expect([t.name, t.key, t.noteHead, t.tags]).toEqual(["Department", "Code", "Note", true]); expect([cp.name, cp.key, cp.unique]).toEqual(["Label", "Number", "key"]);
    expect(parseImport("A,1,hello,prod;x", t)).toEqual([{ name: "A", key: "1", system: "", tags: ["prod", "x"], note: "hello" }]);
    expect(parseTable(tableEntry({ id: "d", title: "Depts", heads: { name: "Department" }, cprops: true }))).toMatchObject({ heads: { name: "Department", key: "", note: "" }, cprops: true });
  });
  it("custom tables with their own columns: roles, rows by column id, import by heading", () => {
    const def = { id: "d", title: "Depts", cols: [{ id: "c1", name: "Department" }, { id: "c2", name: "Code" }, { id: "c3", name: "Campus" }], valueCol: "c1", hintCol: "c2" }, t = customSection(def);
    expect([t.name, t.key, t.valueCol, t.hintCol, t.unique]).toEqual(["Department", "Code", "c1", "c2", "name"]);
    const e = toEntry(t.kind, { name: "Law", key: "L01", cells: { c1: "Law", c2: "L01", c3: "Brisbane" } }, "d"); expect(readEntry(t, e).cells.c3).toBe("Brisbane");
    const moved = customSection({ ...def, valueCol: "c3", hintCol: "c1" }); expect(readEntry(moved, e)).toMatchObject({ name: "Brisbane", key: "Law" });
    expect(parseImportCols("Campus,Department,Code\nBris,Law,L01", t)[0]).toMatchObject({ name: "Law", key: "L01", cells: { c1: "Law", c2: "L01", c3: "Bris" } });
    expect(parseImportCols("Law,L01,Bris,x;y", t)[0]).toMatchObject({ name: "Law", tags: ["x", "y"] });
    const old = customSection({ id: "o", title: "Old", heads: {} }); expect(readEntry(old, toEntry(old.kind, { name: "A", key: "1", note: "n" }, "o")).cells).toEqual({ name: "A", key: "1", note: "n" });
    expect(validateTable("New", [], [], null, [{ id: "a", name: "X" }, { id: "b", name: "x" }])).toMatch(/different/); expect(validateTable("New", [], [], null, [])).toMatch(/at least/);
    expect(normCols([{ id: "a", name: " X " }, { id: "a", name: "dup" }, { id: "b", name: "" }])).toEqual([{ id: "a", name: "X" }]);
  });
  it("custom tables: definitions, binds, and rows kept apart by table id", () => {
    expect(normBinds("departmentname, EmployeeType;departmentname 9x")).toEqual(["departmentname", "EmployeeType"]);
    const def = { id: "abc", title: "Departments", binds: ["departmentname"] }, e = tableEntry(def); expect(parseTable(e)).toMatchObject(def);
    expect(validateTable("departments", [], [def])).toMatch(/exists/); expect(validateTable("Employee types", [], [])).toMatch(/exists/); expect(validateTable("Campuses", ["a"], [def])).toBe("ok");
    const a = customSection(def), b = customSection({ id: "xyz", title: "Campuses", binds: [] });
    const saved = [toEntry(a.kind, { name: "Law", key: "" }, "abc"), toEntry(b.kind, { name: "Brisbane" }, "xyz")];
    expect(saved.filter(mine(a)).map((x) => fromSaved(x).name)).toEqual(["Law"]); expect(validate(a, { name: "Law", key: "" }, [])).toBe("ok");
    const r = mergeEntries(saved, a, [{ name: "Arts", key: "" }, { name: "law", key: "2" }]); expect([r.added, r.updated]).toEqual([1, 1]); expect(r.list.filter(mine(b)).length).toBe(1);
  });
  it("ranks a typed key first", () => { expect(endpointRank("12", [{ name: "AD", key: "7" }, { name: "Entra ID", key: "12" }])).toEqual(["Entra ID"]); expect(endpointRank("en", [{ name: "Exchange", key: "1" }, { name: "Entra ID", key: "2" }])).toEqual(["Entra ID"]); });
  it("has built-in custom property and extension attribute tables", () => {
    const cpb = SECTIONS.find((x) => x.id === "customprops"), ea = SECTIONS.find((x) => x.id === "extattrs");
    expect([cpb.group, cpb.labelOf, ea.group, ea.labelOf]).toEqual(["Saviynt", "customproperty", "Microsoft", "extensionAttribute"]);
    expect(validate(ea, { name: "Cost centre", key: "3" }, [])).toBe("ok"); expect(validate(ea, { name: "x", key: "16" }, [])).not.toBe("ok"); expect(validate(ea, { name: "x", key: "0" }, [])).not.toBe("ok");
    expect(validate(ea, { name: "Other", key: "3" }, [{ name: "Cost centre", key: "3" }])).toMatch(/already has that number/);
    expect(validate(cpb, { name: "Campus", key: "65" }, [])).toBe("ok");
  });
  it("keeps where a column takes its values from", () => {
    expect(normCols([{ id: "a", name: "Dept", from: "c:abc" }, { id: "b", name: "Code", from: "bad id!" }])).toEqual([{ id: "a", name: "Dept", from: "c:abc" }, { id: "b", name: "Code" }]);
    expect(missingFrom(["Sydney", "sydney ", "Perth", ""], ["Sydney", "Brisbane"])).toEqual(["Perth"]);
  });
  it("finds entries that share a key", () => {
    const rows = [{ name: "A", key: "12" }, { name: "B", key: "12" }, { name: "C", key: "" }, { name: "D", key: "" }, { name: "E", key: "7" }];
    expect(duplicateKeys(ep, rows)).toEqual([{ key: "12", names: ["A", "B"] }]);
    expect(sharesKey(ep, { name: "F", key: "12" }, rows)).toEqual(["A", "B"]); expect(sharesKey(ep, { name: "F", key: "" }, rows)).toEqual([]);
    expect(duplicateKeys(SECTIONS.find((x) => x.id === "extattrs"), rows)).toEqual([]); // the number is already unique there
    expect(duplicateKeys(SECTIONS.find((x) => x.id === "employeetypes"), rows)).toEqual([]);
  });
  it("exports a table as CSV that imports back", () => {
    const rows = [{ name: "Corporate AD", key: "12", system: "Active Directory", note: 'say "hi", ok', tags: ["a", "b"] }], csv = exportTableCsv(ep, rows);
    expect(csv.split("\r\n")[0]).toBe("Endpoint name,Endpoint key,System name,Note,Tags");
    expect(parseImport(csv, ep)).toEqual([{ name: "Corporate AD", key: "12", system: "Active Directory", tags: ["a", "b"], note: 'say "hi", ok' }]);
    const t = customSection({ id: "d", title: "Depts", binds: [], cols: [{ id: "a", name: "Department" }, { id: "b", name: "Code" }], valueCol: "a", hintCol: "b" }), e = [{ name: "Law", key: "L", cells: { a: "Law", b: "L" }, tags: ["x"] }];
    expect(exportTableCsv(t, e)).toBe("Department,Code,Tags\r\nLaw,L,x\r\n"); expect(parseImportCols(exportTableCsv(t, e), t)[0]).toMatchObject({ cells: { a: "Law", b: "L" }, tags: ["x"] });
    expect(tableFields(SECTIONS.find((x) => x.id === "employeetypes")).map((f) => f.label)).toEqual(["Employee type", "Note"]);
  });
});
