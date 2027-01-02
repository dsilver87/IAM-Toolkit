import { describe, it, expect } from "vitest";
import { splitItems, compareLists, LINE_TOOLS, listStats, sqlList } from "./lists.js";
import { b64Encode, b64Decode, urlEncode, urlDecode } from "./encode.js";
import { parseJson, formatJson, minifyJson, sortKeysDeep, jsonStats } from "./jsonfmt.js";
import { diffLines, collapseContext } from "./diff.js";

describe("lists", () => {
  it("splits on lines, optionally on commas/semicolons, dropping blanks", () => {
    expect(splitItems(" a \n\n b\r\nc ")).toEqual(["a", "b", "c"]);
    expect(splitItems("a, b;c\td", { splitCommas: true })).toEqual(["a", "b", "c", "d"]);
    expect(splitItems("Smith, John")).toEqual(["Smith, John"]);
    expect(splitItems("a, b;c d", { splitOn: [","] })).toEqual(["a", "b;c d"]);
    expect(splitItems("a b\nc|d", { splitOn: [" ", "|"] })).toEqual(["a", "b", "c", "d"]);
    expect(splitItems("a.b*c", { splitOn: [".", "*"] })).toEqual(["a", "b", "c"]);
    expect(splitItems("a||b", { splitOn: ["||"] })).toEqual(["a", "b"]);
  });
  it("compares lists ignoring case by default", () => {
    const r = compareLists("Alice@x.com\nbob@x.com\ncarol@x.com\nbob@x.com", "ALICE@X.COM\ndave@x.com");
    expect(r.both).toEqual(["Alice@x.com"]);
    expect(r.onlyA).toEqual(["bob@x.com", "carol@x.com"]);
    expect(r.onlyB).toEqual(["dave@x.com"]);
    expect(r.union).toEqual(["Alice@x.com", "bob@x.com", "carol@x.com", "dave@x.com"]);
    expect(r.either).toEqual(["bob@x.com", "carol@x.com", "dave@x.com"]);
    expect(r.dupesA).toEqual(["bob@x.com"]);
    expect([r.countA, r.countB]).toEqual([3, 2]);
  });
  it("can be case sensitive", () => {
    expect(compareLists("A", "a", { ignoreCase: false }).both).toEqual([]);
  });
  it("line tools", () => {
    expect(LINE_TOOLS.sortAsc("b\nA\nc10\nc2")).toBe("A\nb\nc2\nc10");
    expect(LINE_TOOLS.sortDesc("a\nb")).toBe("b\na");
    expect(LINE_TOOLS.dedupe("a\nA\nb\n\nb")).toBe("a\nb");
    expect(LINE_TOOLS.dedupe("a\nA", { ignoreCase: false })).toBe("a\nA");
    expect(LINE_TOOLS.trim(" a \nb ")).toBe("a\nb");
    expect(LINE_TOOLS.removeBlank("a\n\n \nb")).toBe("a\nb");
    expect(LINE_TOOLS.reverse("1\n2\n3")).toBe("3\n2\n1");
    expect(LINE_TOOLS.lower("AbC")).toBe("abc");
    expect(listStats("a\nA\nb\n")).toEqual({ total: 3, unique: 2, duplicates: 1 });
  });
});

describe("encode", () => {
  it("base64 round-trips UTF-8 including non-ASCII", () => {
    expect(b64Encode("hello")).toBe("aGVsbG8=");
    expect(b64Decode("aGVsbG8=").text).toBe("hello");
    const s = "Zoë – 日本語 😀";
    expect(b64Decode(b64Encode(s)).text).toBe(s);
  });
  it("UTF-16LE matches PowerShell -EncodedCommand", () => {
    expect(b64Encode("Get-Date", { encoding: "utf16le" })).toBe("RwBlAHQALQBEAGEAdABlAA==");
    expect(b64Decode("RwBlAHQALQBEAGEAdABlAA==", { encoding: "utf16le" }).text).toBe("Get-Date");
  });
  it("url-safe and padding options", () => {
    expect(b64Encode("??>>", { urlSafe: true })).toBe("Pz8-Pg==");
    expect(b64Encode("??>>", { urlSafe: true, pad: false })).toBe("Pz8-Pg");
    expect(b64Decode("Pz8-Pg").text).toBe("??>>");
    expect(b64Decode("Pz8+Pg==").text).toBe("??>>");
  });
  it("decodes the objectGUID sample and ignores whitespace", () => {
    expect([...b64Decode("1MOyofblkHirze8SNFZ4kA==").bytes].length).toBe(16);
    expect(b64Decode("aGVs\n bG8=").text).toBe("hello");
  });
  it("reports bad input clearly", () => {
    expect(b64Decode("not base64!").error).toMatch(/valid Base64/);
    expect(b64Decode("abcde").error).toMatch(/length/);
    const bin = b64Decode("//79");
    expect(bin.text).toBeNull();
    expect(bin.hex).toBe("ff fe fd");
  });
  it("url encode/decode", () => {
    expect(urlEncode("a b&c=d/é").text).toBe("a%20b%26c%3Dd%2F%C3%A9");
    expect(urlEncode("https://x.com/a b?q=1", "full").text).toBe("https://x.com/a%20b?q=1");
    expect(urlDecode("a%20b%26c").text).toBe("a b&c");
    expect(urlDecode("a+b").text).toBe("a+b");
    expect(urlDecode("a+b", { plusAsSpace: true }).text).toBe("a b");
    expect(urlDecode("%E0%A4%A").error).toMatch(/Malformed/);
  });
});

describe("json", () => {
  it("formats, minifies and sorts", () => {
    expect(formatJson('{"b":1,"a":[1,2]}', { indent: 2 }).text).toBe('{\n  "b": 1,\n  "a": [\n    1,\n    2\n  ]\n}');
    expect(formatJson('{"b":1,"a":2}', { sortKeys: true }).text).toBe('{\n  "a": 2,\n  "b": 1\n}');
    expect(formatJson('{"a":1}', { indent: "tab" }).text).toBe('{\n\t"a": 1\n}');
    expect(minifyJson('{ "a" : [ 1 , 2 ] }').text).toBe('{"a":[1,2]}');
    expect(sortKeysDeep({ b: { d: 1, c: 2 }, a: 0 })).toEqual({ a: 0, b: { c: 2, d: 1 } });
  });
  it("reports error position", () => {
    const r = parseJson('{\n  "a": 1,\n  "b": }');
    expect(r.error).toBeTruthy();
    expect(r.line).toBe(3);
    expect(parseJson('{"a":').line).toBe(1);
    expect(parseJson("{'a':1}").error).toMatch(/double quotes/);
    expect(parseJson('{"a":1,}').error).toMatch(/property name/);
    expect(parseJson('[1 2]')).toMatchObject({ line: 1, col: 4 });
    expect(parseJson('{"a":1} x').error).toMatch(/extra content/);
    expect(parseJson("").error).toMatch(/end/);
    expect(parseJson('{"a":"x\ny"}').error).toBeTruthy();
  });
  it("stats", () => {
    expect(jsonStats({ a: [1, { b: 2 }] })).toMatchObject({ type: "object", top: "1 top-level key(s)", keys: 2, depth: 3 });
  });
});

describe("diff", () => {
  const types = (r) => r.ops.map((o) => (o.type === "eq" ? "=" : o.type === "add" ? "+" : "-")).join("");
  it("detects adds, removes and unchanged lines", () => {
    const r = diffLines("a\nb\nc\nd", "a\nc\nd\ne");
    expect(types(r)).toBe("=-==+");
    expect([r.added, r.removed]).toEqual([1, 1]);
    expect(r.ops.find((o) => o.type === "del")).toMatchObject({ text: "b", a: 2 });
    expect(r.ops.find((o) => o.type === "add")).toMatchObject({ text: "e", b: 4 });
  });
  it("handles identical, empty and replaced content", () => {
    expect(diffLines("x\ny", "x\ny").same).toBe(true);
    expect(diffLines("", "a").added).toBe(1);
    expect(types(diffLines("a", "b"))).toBe("-+");
  });
  it("can ignore whitespace and case", () => {
    expect(diffLines("a   b", "a b", { ignoreWhitespace: true }).same).toBe(true);
    expect(diffLines("Hello", "hello", { ignoreCase: true }).same).toBe(true);
    expect(diffLines("Hello", "hello").same).toBe(false);
  });
  it("collapses long unchanged runs", () => {
    const a = Array.from({ length: 30 }, (_, i) => `l${i}`).join("\n");
    const b = a.replace("l15", "CHANGED");
    const c = collapseContext(diffLines(a, b).ops, 2);
    expect(c.filter((o) => o.type === "skip").map((o) => o.count)).toEqual([13, 12]);
    expect(c.filter((o) => o.type !== "skip")).toHaveLength(6);
  });
  it("refuses very large mismatched inputs instead of freezing", () => {
    const big = (p) => Array.from({ length: 4000 }, (_, i) => p + i).join("\n");
    expect(diffLines(big("a"), big("b")).error).toMatch(/too large/);
  });
});

describe("sqlList", () => {
  it("formats values for an IN clause", () => { expect(sqlList("123456\n234908").text).toBe("('123456','234908')"); });
  it("trims, skips blanks and removes duplicates", () => {
    const r = sqlList("  a \n\nb\nA\n"); expect(r.text).toBe("('a','b')"); expect(r.count).toBe(2);
    expect(sqlList("a\na", { dedupe: false }).text).toBe("('a','a')");
  });
  it("doubles apostrophes inside a value", () => { expect(sqlList("O'Brien").text).toBe("('O''Brien')"); });
  it("does not double-quote values that arrive already quoted or with a trailing comma", () => {
    expect(sqlList("'123',\n\"456\",\n789,").text).toBe("('123','456','789')");
    expect(sqlList("'O''Brien'").text).toBe("('O''Brien')");
  });
  it("can leave values unquoted or the brackets off", () => {
    expect(sqlList("1\n2", { quote: false }).text).toBe("(1,2)"); expect(sqlList("1\n2", { brackets: false }).text).toBe("'1','2'");
  });
  it("can put one value per line", () => { expect(sqlList("a\nb", { multiline: true }).text).toBe("(\n  'a',\n  'b'\n)"); expect(sqlList("a\nb", { multiline: true, brackets: false }).text).toBe("'a',\n'b'"); });
  it("splits into lists of at most N values", () => {
    const r = sqlList("1\n2\n3\n4\n5", { chunk: 2 }); expect(r.lists).toBe(3); expect(r.text).toBe("('1','2')\n\n('3','4')\n\n('5')"); expect(r.count).toBe(5);
  });
  it("takes an array and handles an empty list", () => { expect(sqlList(["x", "y"]).text).toBe("('x','y')"); expect(sqlList("").text).toBe(""); expect(sqlList("").count).toBe(0); });
});

describe("Lists case and sort tools", () => {
  const T = LINE_TOOLS;
  it("title case handles names", () => {
    expect(T.title("ALICIA TURNER\nmary-jane o'brien\nJOHN MCDONALD\n\nbob (contractor)")).toBe("Alicia Turner\nMary-Jane O'Brien\nJohn McDonald\n\nBob (Contractor)");
    expect(T.title("don't")).toBe("Don't");
  });
  it("sentence case", () => { expect(T.sentence("ALICIA TURNER\n\nsales TEAM")).toBe("Alicia turner\n\nSales team"); });
  it("identifier styles split on spaces, punctuation and camel boundaries", () => {
    expect(T.snake("Sales Team AU")).toBe("sales_team_au");
    expect(T.kebab("salesTeam-AU_x")).toBe("sales-team-au-x");
    expect(T.camel("Sales Team AU")).toBe("salesTeamAu");
    expect(T.pascal("sales team au")).toBe("SalesTeamAu");
    expect(T.upperSnake("Sales Team AU")).toBe("SALES_TEAM_AU");
    expect(T.snake("a\n\nb c")).toBe("a\n\nb_c");
  });
  it("numeric sort puts numbers in order and the rest last, in original order", () => {
    expect(T.sortNum("10\n9\nb\n1,000\na\n-2")).toBe("-2\n9\n10\n1,000\nb\na");
  });
  it("sort by length then A to Z", () => { expect(T.sortLen("ccc\nb\naa\na")).toBe("a\nb\naa\nccc"); });
});

describe("sortNumDesc", () => {
  it("puts the biggest number first and keeps lines that are not numbers at the end", () => {
    expect(LINE_TOOLS.sortNumDesc("10\n9\nb\n1,000\na\n-2")).toBe("1,000\n10\n9\n-2\nb\na");
  });
});
