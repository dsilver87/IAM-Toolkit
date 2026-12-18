import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { recolorPixels } from "./logo.js";
import { buildBackup, parseBackup } from "./backup.js";

// theme.js is a classic script that runs in <head>, so it is loaded into a stub page.
function load(stored = {}) {
  const attrs = {}, styles = {}, ls = { ...stored };
  const el = { id: "", textContent: "", remove() { delete styles.el; } };
  const doc = { documentElement: { setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; } }, head: { appendChild: (e) => { styles.el = e; } }, getElementById: () => styles.el || null, createElement: () => el, readyState: "complete", addEventListener() {} };
  const ctx = { document: doc, localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } }, addEventListener() {}, chrome: { storage: { local: { set() {} } }, runtime: { getURL: (p) => p } } };
  ctx.window = ctx; vm.runInNewContext(readFileSync(new URL("../theme.js", import.meta.url), "utf8"), ctx);
  return { T: ctx.IAMTheme, attrs, styles, ls };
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
