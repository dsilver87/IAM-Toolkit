import { describe, it, expect } from "vitest";
import { buildWorkflowsFile, parseWorkflowsFile, runWorkflow, runStep, cleanWorkflows, cleanStep, mergeWorkflows, csvHeaders, STARTER_WORKFLOWS, MAX_STEPS, MAX_WORKFLOWS } from "./workflows.js";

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
    expect(csvHeaders("just a list\nof lines")).toEqual(["just a list"]);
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
