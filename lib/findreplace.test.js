import { describe, it, expect } from "vitest";
import { replaceLines, cleanFindPresets, mergeFindPresets, STARTER_PRESETS, MAX_FIND_PRESETS } from "./findreplace.js";

const rl = (t, o) => replaceLines(t, o);
describe("replaceLines", () => {
  it("plain text replaces every occurrence and treats symbols literally", () => {
    expect(rl("a.b.c\nx.y", { find: ".", repl: "-" }).text).toBe("a-b-c\nx-y");
    expect(rl("cost (5)", { find: "(5)", repl: "$1" }).text).toBe("cost $1");   // $ is literal in plain mode
  });
  it("extracts the ID from 'Name(ID)' with a capture group", () => {
    const r = rl("Alicia Turner(S00452974)\nBob Lee(S1)\nno id here", { find: "^.*\\((.*)\\)\\s*$", repl: "$1", regex: true });
    expect(r.text).toBe("S00452974\nS1\nno id here"); expect(r.lines).toBe(2); expect(r.sample).toEqual(["Alicia Turner(S00452974)", "S00452974"]);
  });
  it("starter presets do what they say", () => {
    const txt = "Alicia Turner(S00452974)\nBob Lee(S1)";
    const [inside, before] = STARTER_PRESETS;
    expect(rl(txt, inside).text).toBe("S00452974\nS1");
    expect(rl(txt, before).text).toBe("Alicia Turner\nBob Lee");
  });
  it("^ and $ work on each line, so they add a prefix or suffix", () => {
    expect(rl("a\nb", { find: "^", repl: "x-", regex: true }).text).toBe("x-a\nx-b");
    expect(rl("a\nb", { find: "$", repl: ";", regex: true }).text).toBe("a;\nb;");
  });
  it("supports $&, $$ and ignores a group that doesn't exist", () => {
    expect(rl("abc", { find: "b", repl: "[$&]", regex: true }).text).toBe("a[b]c");
    expect(rl("abc", { find: "b", repl: "$$", regex: true }).text).toBe("a$c");
    expect(rl("abc", { find: "b", repl: "$3", regex: true }).text).toBe("a$3c");
  });
  it("ignore case, and keeps CRLF line endings and blank lines", () => {
    expect(rl("Foo\r\n\r\nfoo", { find: "FOO", repl: "x", ignoreCase: true }).text).toBe("x\r\n\r\nx");
    expect(rl("Foo", { find: "FOO", repl: "x" }).lines).toBe(0);
  });
  it("reports a bad pattern and leaves the text alone", () => {
    const r = rl("abc", { find: "(", repl: "", regex: true });
    expect(r.error).toMatch(/valid pattern/); expect(r.text).toBe("abc");
  });
  it("an empty find does nothing", () => { expect(rl("abc", { find: "", repl: "x" }).lines).toBe(0); });
  it("named groups work", () => { expect(rl("a1", { find: "(?<d>\\d)", repl: "<$1>", regex: true }).text).toBe("a<1>"); });
});

describe("presets", () => {
  it("cleans, dedupes by name and caps", () => {
    const l = cleanFindPresets([{ name: " A ", find: "x" }, { name: "a", find: "y" }, { name: "", find: "z" }, { name: "B", find: "" }, null, { name: "C", find: "c", repl: "d", regex: true, ic: true }]);
    expect(l.map((p) => p.name)).toEqual(["A", "C"]); expect(l[1]).toEqual({ name: "C", find: "c", repl: "d", regex: true, ic: true });
    expect(cleanFindPresets(Array.from({ length: 50 }, (_, i) => ({ name: "p" + i, find: "x" })))).toHaveLength(MAX_FIND_PRESETS);
  });
  it("merge adds only new names", () => {
    const m = mergeFindPresets([{ name: "A", find: "x" }], [{ name: "a", find: "other" }, { name: "B", find: "y" }]);
    expect(m.added).toBe(1); expect(m.list.map((p) => p.name)).toEqual(["A", "B"]);
  });
  it("starters are valid", () => { expect(cleanFindPresets(STARTER_PRESETS)).toHaveLength(2); });
});
