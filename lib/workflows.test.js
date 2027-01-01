import { describe, it, expect } from "vitest";
import { runWorkflow, runStep, cleanWorkflows, cleanStep, mergeWorkflows, csvHeaders, STARTER_WORKFLOWS, MAX_STEPS, MAX_WORKFLOWS } from "./workflows.js";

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
