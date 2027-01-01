import { describe, it, expect } from "vitest";
import { csvTable, importWorkflows, buildWorkflowsFile, parseWorkflowsFile, runWorkflow, runStep, cleanWorkflows, cleanStep, mergeWorkflows, csvHeaders, STARTER_WORKFLOWS, MAX_STEPS, MAX_WORKFLOWS } from "./workflows.js";

const TASKS = 'Endpoint,User,Task Type\r\nAD,Alicia Turner(S00452974),Create\r\nAD,Bob Lee(S1),Update\r\nEntra,Alicia Turner(S00452974),Update\r\nEntra,,Create\r\nAD,"Carol, Jr(S123)",Create';

describe("running a workflow", () => {
  it("takes a CSV column to a SQL IN list (starter 1)", () => {
    const steps = [{ ...STARTER_WORKFLOWS[0].steps[0], col: "User" }, ...STARTER_WORKFLOWS[0].steps.slice(1)];
    const r = runWorkflow(steps, TASKS);
    expect(r.error).toBeNull();
    expect(r.result).toBe("('Alicia Turner(S00452974)','Bob Lee(S1)','Carol, Jr(S123)')");
    expect(r.count).toBe(3);
    expect(r.stages.map((s) => s.count)).toEqual([4, 3, 3]);
  });
  it("pulls the IDs out of the brackets (starter 2)", () => {
    const steps = [{ ...STARTER_WORKFLOWS[1].steps[0], col: "user" }, ...STARTER_WORKFLOWS[1].steps.slice(1)];
    const r = runWorkflow(steps, TASKS);
    expect(r.result).toBe("('S00452974','S1','S123')");
    expect(r.stages[1].sample).toEqual(["Alicia Turner(S00452974)", "S00452974"]);
  });
  it("asks for a column rather than guessing", () => {
    const r = runWorkflow([{ type: "column", col: "" }, { type: "sql", quote: true, brackets: true, multiline: false, dedupe: true, chunk: 0 }], TASKS);
    expect(r.error).toBeNull();
    expect(r.stages[0].note).toBe("Pick a column.");
    expect(r.result).toBe("");
  });
  it("names the columns when the chosen one isn't there", () => {
    const r = runWorkflow([{ type: "column", col: "Person" }], TASKS);
    expect(r.error).toMatch(/no column called "Person".*Endpoint, User, Task Type/);
    expect(r.failedAt).toBe(0);
  });
  it("works on a plain list when there is no column step", () => {
    const r = runWorkflow([{ type: "clean", trim: true, blanks: true, dedupe: true, ic: true }, { type: "sort", mode: "az" }], " b \n\nA\na\nc");
    expect(r.result).toBe("A\nb\nc");
  });
  it("splits pasted text on the chosen separators", () => {
    const r = runWorkflow([{ type: "split", comma: true, semi: true, tab: false, space: false, other: "|" }], "a, b;c|d\ne");
    expect(r.result).toBe("a\nb\nc\nd\ne");
  });
  it("changes case and sorts", () => {
    expect(runWorkflow([{ type: "case", mode: "upper" }, { type: "sort", mode: "za" }], "b\na\nc").result).toBe("C\nB\nA");
    expect(runWorkflow([{ type: "sort", mode: "num" }], "10\n2\n100").result).toBe("2\n10\n100");
  });
  it("compares with a second list", () => {
    const base = { type: "compare", list: "B@X.COM\nz@x.com", ic: true };
    expect(runWorkflow([{ ...base, kind: "both" }], "a@x.com\nb@x.com").result).toBe("b@x.com");
    expect(runWorkflow([{ ...base, kind: "onlyA" }], "a@x.com\nb@x.com").result).toBe("a@x.com");
    expect(runWorkflow([{ ...base, kind: "both", ic: false }], "a@x.com\nb@x.com").result).toBe("");
    expect(runWorkflow([{ ...base, list: "" }], "a").stages[0].note).toMatch(/Paste the list/);
  });
  it("formats SQL in chunks and one per line", () => {
    const r = runWorkflow([{ type: "sql", quote: true, brackets: true, multiline: false, dedupe: true, chunk: 2 }], "a\nb\nc");
    expect(r.result).toBe("('a','b')\n\n('c')");
    expect(runWorkflow([{ type: "sql", quote: false, brackets: false, multiline: true, dedupe: true, chunk: 0 }], "a\nb").result).toBe("a,\nb");
  });
  it("doubles apostrophes in SQL values", () => {
    expect(runWorkflow([{ type: "sql", quote: true, brackets: true, multiline: false, dedupe: true, chunk: 0 }], "O'Brien").result).toBe("('O''Brien')");
  });
  it("stops at a bad pattern and keeps the last good result", () => {
    const r = runWorkflow([{ type: "case", mode: "upper" }, { type: "replace", find: "(", repl: "", regex: true, ic: false }, { type: "sort", mode: "az" }], "a\nb");
    expect(r.error).toMatch(/valid pattern/);
    expect(r.failedAt).toBe(1);
    expect(r.result).toBe("A\nB");
  });
  it("won't run a step after the SQL step, or a column step that isn't first", () => {
    expect(runWorkflow([{ type: "sql", quote: true, brackets: true, multiline: false, dedupe: true, chunk: 0 }, { type: "sort", mode: "az" }], "a").error).toMatch(/Nothing can come after/);
    expect(runWorkflow([{ type: "clean", trim: true, blanks: true, dedupe: false, ic: true }, { type: "column", col: "User" }], TASKS).error).toMatch(/first step/);
  });
  it("keeps a multi-line cell on one line", () => {
    const r = runWorkflow([{ type: "column", col: "a" }], 'a,b\n"x\ny",1');
    expect(r.result).toBe("x y");
  });
  it("a replace with nothing to find leaves items alone", () => {
    expect(runStep({ type: "replace", find: "", repl: "", regex: false, ic: false }, ["a"]).items).toEqual(["a"]);
  });
});

describe("headers", () => {
  it("reads the first row of pasted CSV", () => {
    expect(csvHeaders(TASKS)).toEqual(["Endpoint", "User", "Task Type"]);
    expect(csvHeaders("")).toEqual([]);
    expect(csvHeaders("just a list\nof lines")).toEqual(["Column 1"]);   // one column, no sign of headings: a plain list
  });
});

describe("saved workflows", () => {
  const ok = { name: "  My   flow ", steps: [{ type: "sort", mode: "za" }, { type: "nope" }, { type: "sql", quote: 1, chunk: 77, extra: "x" }] };
  it("cleans names and steps", () => {
    const [w] = cleanWorkflows([ok]);
    expect(w.name).toBe("My flow");
    expect(w.steps).toEqual([{ type: "sort", mode: "za" }, { type: "sql", quote: true, brackets: true, multiline: false, dedupe: true, chunk: 0 }]);
  });
  it("drops bad, empty and duplicate workflows", () => {
    expect(cleanWorkflows([null, { name: "", steps: [{ type: "sort" }] }, { name: "x", steps: [] }, { name: "x", steps: [{ type: "nope" }] }, { name: "A", steps: [{ type: "sort" }] }, { name: "a", steps: [{ type: "case" }] }]).map((w) => w.name)).toEqual(["A"]);
  });
  it("caps the steps and the number of workflows", () => {
    expect(cleanWorkflows([{ name: "x", steps: Array(30).fill({ type: "sort" }) }])[0].steps.length).toBe(MAX_STEPS);
    expect(cleanWorkflows(Array.from({ length: 50 }, (_, i) => ({ name: "n" + i, steps: [{ type: "sort" }] }))).length).toBe(MAX_WORKFLOWS);
  });
  it("caps the saved second list", () => {
    expect(cleanStep({ type: "compare", list: "x".repeat(50000), kind: "both" }).list.length).toBe(20000);
  });
  it("merges by name", () => {
    const m = mergeWorkflows([{ name: "A", steps: [{ type: "sort" }] }], [{ name: "a", steps: [{ type: "case" }] }, { name: "B", steps: [{ type: "case" }] }]);
    expect(m.added).toBe(1);
    expect(m.list.map((w) => w.name)).toEqual(["A", "B"]);
  });
  it("starters are valid as they are", () => {
    expect(cleanWorkflows(STARTER_WORKFLOWS)).toEqual(STARTER_WORKFLOWS);
  });
});

describe("extract, add text and list formats", () => {
  it("extracts email addresses from pasted recipients", () => {
    const r = runWorkflow([{ type: "extract", kind: "email", pattern: "", ic: false }, { type: "case", mode: "lower" }, { type: "clean", trim: true, blanks: true, dedupe: true, ic: true }],
      "Alicia Turner <Alicia.Turner@x.com>; Bob O'Brien <bob.o'brien@y.org>\nalicia.turner@X.COM");
    expect(r.result).toBe("alicia.turner@x.com\nbob.o'brien@y.org");
  });
  it("extracts GUIDs and numbers, and drops items with no match", () => {
    expect(runWorkflow([{ type: "extract", kind: "guid", pattern: "", ic: false }], "id=3F2504E0-4F89-41D3-9A0C-0305E82C3301 x\nnothing").result).toBe("3F2504E0-4F89-41D3-9A0C-0305E82C3301");
    expect(runWorkflow([{ type: "extract", kind: "number", pattern: "", ic: false }], "a12 b345\nc").result).toBe("12\n345");
  });
  it("extracts with your own pattern, using a (group) when there is one", () => {
    expect(runWorkflow([{ type: "extract", kind: "custom", pattern: "S\\d+", ic: false }], "Alicia (S00452974) and S1").result).toBe("S00452974\nS1");
    expect(runWorkflow([{ type: "extract", kind: "custom", pattern: "\\((S\\d+)\\)", ic: false }], "Alicia (S00452974) and S1").result).toBe("S00452974");
    expect(runWorkflow([{ type: "extract", kind: "custom", pattern: "(", ic: false }], "a").error).toMatch(/valid pattern/);
    expect(runWorkflow([{ type: "extract", kind: "custom", pattern: "", ic: false }], "a").stages[0].note).toMatch(/pattern/);
  });
  it("adds text before and after, leaving blank items alone", () => {
    expect(runStep({ type: "affix", prefix: "", suffix: "@example.test" }, ["s1", "", "s2"]).items).toEqual(["s1@example.test", "", "s2@example.test"]);
    expect(runWorkflow([{ type: "affix", prefix: "<", suffix: ">" }], "a").result).toBe("<a>");
  });
  const fmt = (o, input = "a\nB'b\nA") => runWorkflow([{ type: "format", kind: "powershell", before: "", sep: ",", after: "", quote: "'", multiline: false, dedupe: true, ...o }], input);
  it("formats a PowerShell array", () => {
    expect(fmt({}).result).toBe("@('a', 'B''b')");
    expect(fmt({ multiline: true }).result).toBe("@('a',\n  'B''b')");
  });
  it("formats a JSON array", () => {
    expect(fmt({ kind: "json" }).result).toBe('["a", "B\'b"]');
    expect(fmt({ kind: "json", multiline: true }, "a\nb").result).toBe('[\n  "a",\n  "b"\n]');
  });
  it("formats a KQL list", () => {
    expect(fmt({ kind: "kql" }, 'a\nb"c').result).toBe('("a", "b\\"c")');
  });
  it("formats a custom layout", () => {
    expect(fmt({ kind: "custom", before: "userPrincipalName in (", sep: ",", after: ")", quote: "'" }, "a@x\nb@x").result).toBe("userPrincipalName in ('a@x','b@x')");
    expect(fmt({ kind: "custom", before: "", sep: "|", after: "", quote: "" }, "a\nb").result).toBe("a|b");
    expect(fmt({ kind: "custom", before: "[", sep: ";", after: "]", quote: "", multiline: true }, "a\nb").result).toBe("[a;\nb]");
  });
  it("a format step is last, and empty input gives an empty result", () => {
    expect(runWorkflow([{ type: "format", kind: "json", before: "", sep: ",", after: "", quote: "", multiline: false, dedupe: true }, { type: "sort", mode: "az" }], "a").error).toMatch(/Nothing can come after/);
    expect(fmt({}, "").result).toBe("");
  });
  it("the new steps survive cleaning", () => {
    const w = { name: "N", steps: [{ type: "extract", kind: "nope", pattern: 5 }, { type: "affix", prefix: "p", suffix: 3 }, { type: "format", kind: "x", sep: 4, quote: "''''" }] };
    expect(cleanWorkflows([w])[0].steps).toEqual([{ type: "extract", kind: "email", pattern: "", ic: false }, { type: "affix", prefix: "p", suffix: "" }, { type: "format", kind: "powershell", before: "", sep: ",", after: "", quote: "'''", multiline: false, dedupe: true }]);
  });
});

describe("workflow files", () => {
  const list = [{ name: "A", steps: [{ type: "sort", mode: "za" }] }, { name: "B", steps: [{ type: "case", mode: "upper" }] }];
  it("round-trips", () => {
    const r = parseWorkflowsFile(buildWorkflowsFile(list));
    expect(r.ok).toBe(true); expect(r.list).toEqual(list);
  });
  it("reads a whole backup file or a bare list", () => {
    expect(parseWorkflowsFile(JSON.stringify({ settings: { workflows: list } })).list).toEqual(list);
    expect(parseWorkflowsFile(JSON.stringify(list)).list).toEqual(list);
  });
  it("says what is wrong with a bad file", () => {
    expect(parseWorkflowsFile("nope").error).toMatch(/isn't a JSON/);
    expect(parseWorkflowsFile("{}").error).toMatch(/no workflows/);
    expect(parseWorkflowsFile(JSON.stringify([{ name: "x", steps: [{ type: "zzz" }] }])).error).toMatch(/None of the workflows/);
  });
  it("counts what it skipped", () => {
    expect(parseWorkflowsFile(JSON.stringify([...list, { name: "", steps: [] }])).skipped).toBe(1);
  });
});

describe("importing with clashing names and descriptions", () => {
  const W = (name, extra = {}) => ({ name, steps: [{ type: "sort", mode: "az" }], ...extra });
  const date = "2027-01-01";
  it("adds a new name as it is and notes the import date", () => {
    const r = importWorkflows([], [W("UPN")], date);
    expect(r.added).toBe(1); expect(r.list[0]).toEqual({ name: "UPN", description: "Imported 2027-01-01", steps: [{ type: "sort", mode: "az" }] });
  });
  it("keeps an existing description and adds the date after it", () => {
    expect(importWorkflows([], [W("UPN", { description: "Students to UPNs" })], date).list[0].description).toBe("Students to UPNs · Imported 2027-01-01");
  });
  it("renames a clash to (2), then (3)", () => {
    const a = W("UPN", { description: "mine" }), b = { ...W("UPN"), steps: [{ type: "sort", mode: "za" }] }, c = { ...W("UPN"), steps: [{ type: "case", mode: "upper" }] };
    const r1 = importWorkflows([a], [b], date);
    expect(r1.list.map((w) => w.name)).toEqual(["UPN", "UPN (2)"]); expect(r1.renamed).toBe(1);
    expect(importWorkflows(r1.list, [c], date).list.map((w) => w.name)).toEqual(["UPN", "UPN (2)", "UPN (3)"]);
  });
  it("matches names without regard to case", () => {
    expect(importWorkflows([W("upn")], [{ ...W("UPN"), steps: [{ type: "sort", mode: "za" }] }], date).list.map((w) => w.name)).toEqual(["upn", "UPN (2)"]);
  });
  it("skips one that is identical to what you already have, including an earlier import", () => {
    const first = importWorkflows([W("UPN")], [{ ...W("UPN"), steps: [{ type: "sort", mode: "za" }] }], date);
    const again = importWorkflows(first.list, [W("UPN")], date), again2 = importWorkflows(first.list, [{ ...W("UPN"), steps: [{ type: "sort", mode: "za" }] }], date);
    expect(again.added).toBe(0); expect(again.same).toBe(1); expect(again.list).toEqual(first.list);
    expect(again2.added).toBe(0); expect(again2.same).toBe(1);
  });
  it("keeps the date when the description is already long, and the name within 40 characters", () => {
    const long = W("n".repeat(40), { description: "x".repeat(300) });
    const r = importWorkflows([W("n".repeat(40))], [{ ...long, steps: [{ type: "sort", mode: "za" }] }], date);
    expect(r.list[1].name.length).toBeLessThanOrEqual(40); expect(r.list[1].name.endsWith(" (2)")).toBe(true);
    expect(r.list[1].description.length).toBeLessThanOrEqual(300); expect(r.list[1].description.endsWith("Imported 2027-01-01")).toBe(true);
  });
  it("stops at the limit", () => {
    const full = Array.from({ length: MAX_WORKFLOWS }, (_, i) => W("n" + i));
    const r = importWorkflows(full, [W("extra")], date);
    expect(r.added).toBe(0); expect(r.overLimit).toBe(1);
  });
  it("descriptions are cleaned and kept through save and export", () => {
    expect(cleanWorkflows([W("d", { description: "  a   b\n c  " })])[0].description).toBe("a b c");
    expect(cleanWorkflows([W("d", { description: 5 })])[0].description).toBe("5");
    expect(cleanWorkflows([W("d", { description: "   " })])[0]).not.toHaveProperty("description");
    expect(parseWorkflowsFile(buildWorkflowsFile([W("d", { description: "keep me" })])).list[0].description).toBe("keep me");
  });
});

describe("header row handling", () => {
  const LIST = "Alicia Walker(128719)\nSamantha Jeyakumar(131774)\nVicki Bredin(131849)";
  const wf = (col, header) => [{ type: "column", col, header }, { type: "replace", find: "^.*\\((.*)\\)\\s*$", repl: "$1", regex: true, ic: false }];
  it("a plain list keeps its first value", () => {
    const r = runWorkflow(wf("Column 1", "auto"), LIST);
    expect(r.result).toBe("128719\n131774\n131849"); expect(r.stages[0].noHeader).toBe(true); expect(r.stages[0].count).toBe(3);
  });
  it("auto still reads a CSV with several columns as having headings", () => {
    const r = runWorkflow([{ type: "column", col: "b", header: "auto" }], "a,b\n1,2\n3,4");
    expect(r.result).toBe("2\n4"); expect(r.stages[0].noHeader).toBeUndefined();
  });
  it("auto reads a one-column CSV as headings when the chosen column is in the first row", () => {
    expect(runWorkflow([{ type: "column", col: "username", header: "auto" }], "username\nS1\nS2").result).toBe("S1\nS2");
  });
  it("yes and no override it", () => {
    expect(runWorkflow([{ type: "column", col: "Alicia Walker(128719)", header: "yes" }], LIST).result).toBe("Samantha Jeyakumar(131774)\nVicki Bredin(131849)");
    expect(runWorkflow([{ type: "column", col: "Column 2", header: "no" }], "a,b\n1,2").result).toBe("b\n2");
  });
  it("csvTable names the columns when there is no header, and the setting survives cleaning", () => {
    expect(csvTable("a,b\n1,2", "no")).toMatchObject({ head: ["Column 1", "Column 2"], header: false });
    expect(cleanStep({ type: "column", col: "x", header: "no" }).header).toBe("no");
    expect(cleanStep({ type: "column", col: "x", header: "weird" }).header).toBe("auto");
  });
});
