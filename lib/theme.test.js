import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { recolorPixels } from "./logo.js";
import { buildBackup, parseBackup, cleanPairs, mergePairs, MAX_PAIRS } from "./backup.js";

// theme.js is a classic script that runs in <head>, so it is loaded into a stub page.
function load(stored = {}) {
  const attrs = {}, styles = {}, ls = { ...stored }, sets = [];
  const el = { id: "", textContent: "", remove() { delete styles.el; } };
  const doc = { documentElement: { setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; } }, head: { appendChild: (e) => { styles.el = e; } }, getElementById: () => styles.el || null, createElement: () => el, readyState: "complete", addEventListener() {} };
  const ctx = { document: doc, localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } }, addEventListener() {}, chrome: { storage: { local: { set(o) { sets.push(o); } } }, runtime: { getURL: (p) => p } } };
  ctx.window = ctx; vm.runInNewContext(readFileSync(new URL("../theme.js", import.meta.url), "utf8"), ctx);
  return { T: ctx.IAMTheme, attrs, styles, ls, sets };
}

describe("accent colour", () => {
  it("accepts #rgb and #rrggbb and rejects the rest", () => {
    const { T } = load();
    expect(T.cleanAccent("#F59E0B")).toBe("#f59e0b"); expect(T.cleanAccent("#abc")).toBe("#aabbcc"); expect(T.cleanAccent("red")).toBe(null); expect(T.cleanAccent("#12345")).toBe(null); expect(T.cleanAccent(null)).toBe(null);
  });
  it("picks dark text on a light accent and white text on a dark one", () => {
    const { T } = load(); expect(T.onAccent("#f59e0b")).toBe("#0b1220"); expect(T.onAccent("#1e3a8a")).toBe("#ffffff");
  });
  it("css sets the accent and its dark variants", () => {
    const { T } = load(), css = T.accentCss("#8b5cf6");
    expect(css).toContain("--accent:#8b5cf6"); expect(css).toContain("[data-theme=dark]"); expect(css).toContain("prefers-color-scheme:dark"); expect(T.accentCss("nope")).toBe("");
  });
  it("applies a stored accent when the page loads, and none for the default cyan", () => {
    expect(load({ accent: "#ec4899" }).styles.el.textContent).toContain("#ec4899");
    expect(load().styles.el).toBeUndefined();
  });
  it("setAccent stores it and null goes back to the default", () => {
    const { T, ls } = load(); T.setAccent("#22c55e"); expect(ls.accent).toBe("#22c55e"); T.setAccent(null); expect(ls.accent).toBeUndefined();
  });
  it("offers cyan first, then six more", () => { const { T } = load(); expect(T.PRESETS.length).toBe(7); expect(T.PRESETS[0]).toEqual(["Cyan", null]); });
});

describe("backup carries the accent", () => {
  it("round-trips a valid accent and drops a bad one", () => {
    const text = buildBackup({ savedRules: [], theme: "dark", accent: "#F59E0B" }, "1.3.1");
    expect(parseBackup(text).settings.accent).toBe("#f59e0b");
    expect(parseBackup(buildBackup({ savedRules: [], accent: "orange" }, "1.3.1")).settings.accent).toBeUndefined();
    expect(parseBackup(buildBackup({ savedRules: [] }, "1.3.1")).settings.accent).toBeUndefined();
  });
});

describe("recolorPixels", () => {
  const px = (r, g, b, a = 255) => new Uint8ClampedArray([r, g, b, a]);
  it("turns the cyan into the accent and keeps its alpha", () => {
    const d = recolorPixels(px(0, 213, 255, 200), "#f59e0b"); expect(d[0]).toBeGreaterThan(200); expect(d[2]).toBeLessThan(60); expect(d[3]).toBe(200);
  });
  it("leaves the dark tile and the white strokes alone", () => {
    expect([...recolorPixels(px(20, 24, 30), "#f59e0b")]).toEqual([20, 24, 30, 255]); expect([...recolorPixels(px(255, 255, 255), "#f59e0b")]).toEqual([255, 255, 255, 255]);
  });
  it("does nothing without a valid accent", () => { expect([...recolorPixels(px(0, 213, 255), null)]).toEqual([0, 213, 255, 255]); });
});

// ---- section colour (--accent2) ----
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lumOf = (c) => { const l = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
const ratio = (a, b) => { const x = lumOf(a), y = lumOf(b), hi = Math.max(x, y), lo = Math.min(x, y); return (hi + 0.05) / (lo + 0.05); };
const WHITE = [255, 255, 255], DARK = hexRgb("#1c2027");
// pull the light and dark values for a variable out of the generated css
const vars = (css) => { const m = /^:root:root\{([^}]*)\}:root:root\[data-theme=dark\]\{([^}]*)\}@media/.exec(css); const get = (blk, k) => new RegExp("--" + k + ":(#[0-9a-f]{6})").exec(blk)?.[1]; return { l: get(m[1], "accent2"), lt: get(m[1], "accent2-text"), d: get(m[2], "accent2"), dt: get(m[2], "accent2-text") }; };
const CASES = [["Cyan", null, "#6d4fd6"], ["Blue", "#3b82f6", "#d6336c"], ["Violet", "#8b5cf6", "#0f9e92"], ["Pink", "#ec4899", "#0f9e92"], ["Red", "#ef4444", "#4f63d8"], ["Orange", "#f59e0b", "#2f6fd0"], ["Green", "#22c55e", "#7c5ce0"], ["teal", "#008080", null], ["yellow", "#ffff00", null], ["navy", "#000080", null]];

describe("section colour", () => {
  it("uses the hand-picked pairing for each preset and the default for cyan", () => {
    const { T } = load();
    for (const [, hex, sec] of CASES.slice(0, 7)) expect(T.pairFor(hex)).toBe(sec);
    expect(vars(T.accentCss("#3b82f6")).l).toBe("#d6336c");
  });
  it("turns a custom primary 150 degrees, with saturation 0.5 to 0.7 and lightness 0.5", () => {
    const { T } = load();
    const hsl = (h) => { const [r, g, b] = hexRgb(h).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let hue = 0; if (d) hue = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return { h: hue * 60, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l }; };
    const t = hsl(T.pairFor("#008080")); expect(Math.abs(t.h - 330)).toBeLessThan(2); expect(t.s).toBeGreaterThanOrEqual(0.49); expect(t.s).toBeLessThanOrEqual(0.71); expect(Math.abs(t.l - 0.5)).toBeLessThan(0.02);
    const y = hsl(T.pairFor("#ffff00")); expect(Math.abs(y.h - 210)).toBeLessThan(2);
  });
  it("keeps a section colour you typed when the primary changes", () => {
    const { T } = load();
    expect(vars(T.accentCss("#3b82f6", "#123456")).l).toBe("#123456"); expect(vars(T.accentCss("#22c55e", "#123456")).l).toBe("#123456");
    expect(T.accentCss("#22c55e", "#123456")).toContain("--accent:#22c55e");
  });
  it("a section colour on its own leaves the default cyan alone", () => {
    const { T } = load(), css = T.accentCss(null, "#123456"); expect(css).toContain("--accent2:#123456"); expect(css).not.toContain("--accent:"); expect(T.accentCss(null, null)).toBe("");
  });
  it("covers the system dark setting as well as the explicit one", () => { const { T } = load(); expect(T.accentCss(null, "#123456")).toMatch(/prefers-color-scheme:dark\)\{:root:root:not\(\[data-theme\]\)\{[^}]*--accent2-text/); });
  it("heading text is at least 4.8:1 in light and dark for every preset and for teal, yellow and navy", () => {
    const { T } = load(), rows = [];
    for (const [name, hex] of CASES) {
      const v = vars(hex ? T.accentCss(hex) : T.accentCss(null, T.pairFor(null))); // cyan has no primary of its own, so its pairing is passed as the section colour
      const lt = v.lt, dt = v.dt; rows.push([name, ratio(hexRgb(lt), WHITE).toFixed(2), ratio(hexRgb(dt), DARK).toFixed(2)]);
      expect(ratio(hexRgb(lt), WHITE), name + " light").toBeGreaterThanOrEqual(4.8); expect(ratio(hexRgb(dt), DARK), name + " dark").toBeGreaterThanOrEqual(5.5);
    }
    expect(rows.length).toBe(10);
  });
  it("the default cyan values in panel.css also pass", () => {
    const css = readFileSync(new URL("../panel.css", import.meta.url), "utf8");
    const l = /:root\{--accent2:(#[0-9a-f]{6});--accent2-text:(#[0-9a-f]{6})\}/.exec(css), d = /:root\[data-theme="dark"\]\{--accent2:(#[0-9a-f]{6});--accent2-text:(#[0-9a-f]{6})\}/.exec(css);
    expect(ratio(hexRgb(l[2]), WHITE)).toBeGreaterThanOrEqual(4.8); expect(ratio(hexRgb(d[2]), DARK)).toBeGreaterThanOrEqual(5.5);
  });
  it("setAccent stores both colours (localStorage and chrome.storage) and paints", () => {
    const { T, ls, sets, attrs, styles } = load(); T.setAccent("#3b82f6", "#123456");
    expect(ls.accent).toBe("#3b82f6"); expect(ls.accent2).toBe("#123456"); expect(sets.at(-1)).toEqual({ accent: "#3b82f6", accent2: "#123456" }); expect(attrs["data-accent2"]).toBe("#123456"); expect(styles.el.textContent).toContain("--accent2:#123456");
    T.setAccent("#3b82f6", null); expect(ls.accent2).toBeUndefined(); expect(sets.at(-1).accent2).toBe(null); expect(T.stored2()).toBe(null);
  });
  it("paints a stored section colour at load, even with the default primary", () => { const { styles } = load({ accent2: "#0f9e92" }); expect(styles.el.textContent).toContain("--accent2:#0f9e92"); });
  it("rejects a bad section colour", () => { const { T } = load(); expect(vars(T.accentCss("#3b82f6", "nope")).l).toBe("#d6336c"); });
});

describe("backup carries the section colour and saved pairs", () => {
  it("round-trips accent2 and pairs, and drops bad ones", () => {
    const pairs = [{ name: "Work", p: "#3B82F6", s: "#D6336C" }, { name: "Auto", p: "#22c55e", s: null }, { name: "work", p: "#000000", s: null }, { name: "  ", p: null, s: null }, { name: "Bad hex", p: "red", s: "#12" }];
    const r = parseBackup(buildBackup({ savedRules: [], accent: "#3b82f6", accent2: "#D6336C", accentPairs: pairs }, "1.3.1")).settings;
    expect(r.accent2).toBe("#d6336c"); expect(r.accentPairs).toEqual([{ name: "Work", p: "#3b82f6", s: "#d6336c" }, { name: "Auto", p: "#22c55e", s: null }, { name: "Bad hex", p: null, s: null }]);
    const none = parseBackup(buildBackup({ savedRules: [], accent2: "x", accentPairs: [] }, "1.3.1")).settings; expect(none.accent2).toBeUndefined(); expect(none.accentPairs).toBeUndefined();
  });
  it("keeps at most 8 pairs, names up to 24 characters and unique", () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ name: "Pair " + i + " " + "x".repeat(30), p: null, s: null }));
    const out = cleanPairs(many); expect(out.length).toBe(MAX_PAIRS); expect(out.every((q) => q.name.length <= 24)).toBe(true);
    expect(new Set(out.map((q) => q.name.toLowerCase())).size).toBe(out.length);
  });
  it("merging adds only new names and stops at 8", () => {
    const a = [{ name: "One", p: "#3b82f6", s: null }], m = mergePairs(a, [{ name: "one", p: null, s: null }, { name: "Two", p: null, s: null }]);
    expect(m.added).toBe(1); expect(m.list.map((q) => q.name)).toEqual(["One", "Two"]);
    expect(mergePairs(Array.from({ length: 8 }, (_, i) => ({ name: "n" + i, p: null, s: null })), [{ name: "extra", p: null, s: null }]).added).toBe(0);
  });
});
