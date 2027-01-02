// Runs in <head> before the page paints: the light/dark theme and the accent colour. The accent is the colour used for buttons, highlights and the logo; the section colour (accent2) is used only for section headings.
(function () {
  var root = document.documentElement;
  function apply(v) { if (v === "light" || v === "dark") root.setAttribute("data-theme", v); else root.removeAttribute("data-theme"); }
  try { apply(localStorage.getItem("theme")); } catch (e) {}
  try { if (localStorage.getItem("density") === "compact") root.setAttribute("data-density", "compact"); } catch (e) {}

  // Presets: [name, hex]. Cyan (null) is the original colour set in shared.css.
  var PRESETS = [["Cyan", null], ["Blue", "#3b82f6"], ["Violet", "#8b5cf6"], ["Pink", "#ec4899"], ["Red", "#ef4444"], ["Orange", "#f59e0b"], ["Green", "#22c55e"]];
  function cleanAccent(v) { var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(v == null ? "" : v).trim()); if (!m) return null; var h = m[1].toLowerCase(); if (h.length === 3) h = h.replace(/./g, "$&$&"); return "#" + h; }
  // Dark text on a light accent, white text on a dark one.
  function onAccent(hex) {
    var h = cleanAccent(hex); if (!h) return "#00181f";
    var c = [1, 3, 5].map(function (i) { var v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 0.35 ? "#0b1220" : "#ffffff";
  }
  // Section colour (--accent2, --accent2-text): used only for section headings. Hand-picked for each preset; a custom primary gets its hue
  // turned 150 degrees (saturation 0.5 to 0.7, lightness 0.5). The text shades are darkened (light theme) or lightened (dark theme) until they read clearly.
  var PAIRS = { "#3b82f6": "#d6336c", "#8b5cf6": "#0f9e92", "#ec4899": "#0f9e92", "#ef4444": "#4f63d8", "#f59e0b": "#2f6fd0", "#22c55e": "#7c5ce0" };
  var DEFAULT_SEC = "#6d4fd6"; // the pairing for the default cyan
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); }
  function hexOf(c) { return "#" + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }).join(""); }
  function lum(c) { var l = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); if (x < y) { var t = x; x = y; y = t; } return (x + 0.05) / (y + 0.05); }
  function toward(c, t, k) { return c.map(function (v, i) { return v + (t[i] - v) * k; }); }
  function secondaryBase(h) {
    if (!h) return DEFAULT_SEC;
    if (PAIRS[h]) return PAIRS[h];
    var c = rgb(h).map(function (v) { return v / 255; }), mx = Math.max.apply(0, c), mn = Math.min.apply(0, c), l = (mx + mn) / 2, d = mx - mn, hue = 0, sat = 0;
    if (d) {
      sat = d / (1 - Math.abs(2 * l - 1));
      hue = mx === c[0] ? ((c[1] - c[2]) / d) % 6 : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
    }
    hue = ((hue * 60 + 150) % 360 + 360) % 360; sat = Math.max(0.5, Math.min(0.7, sat)); l = 0.5;
    var q = sat * (1 - Math.abs(2 * l - 1)), x = q * (1 - Math.abs((hue / 60) % 2 - 1)), m = l - q / 2, r = [[q, x, 0], [x, q, 0], [0, q, x], [0, x, q], [x, 0, q], [q, 0, x]][Math.floor(hue / 60) % 6];
    return hexOf(r.map(function (v) { return (v + m) * 255; }));
  }
  // The text shades: light is darkened toward black in 3% steps until it is at least 4.8:1 on white; dark starts 30% toward white and is lightened until it is at least 5.5:1 on the dark surface (#1c2027).
  function secondaryCss(h, over) {
    var base = over || secondaryBase(h), c = rgb(base), light = c, dark = toward(c, [255, 255, 255], 0.3), k;
    for (k = 0; k < 40 && contrast(light, [255, 255, 255]) < 4.8; k++) light = toward(light, [0, 0, 0], 0.03);
    for (k = 0; k < 30 && contrast(dark, [28, 32, 39]) < 5.5; k++) dark = toward(dark, [255, 255, 255], 0.03);
    return { l: "--accent2:" + base + ";--accent2-text:" + hexOf(light) + ";", d: "--accent2:" + hexOf(dark) + ";--accent2-text:" + hexOf(dark) + ";" };
  }
  function accentCss(hex, secHex) {
    var h = cleanAccent(hex), o = cleanAccent(secHex), light, dark;
    if (!h && !o) return "";
    var sec = secondaryCss(h, o);
    if (!h) { light = sec.l; dark = sec.d; } // default cyan with a section colour of your own
    else {
      light = sec.l + "--accent:" + h + ";--on-accent:" + onAccent(h) + ";--dot:" + h + ";--accent-text:color-mix(in srgb," + h + " 62%,#000);--accent-line:color-mix(in srgb," + h + " 80%,#000);--accent-soft:color-mix(in srgb," + h + " 16%,transparent);--accent-tint:color-mix(in srgb," + h + " 10%,#fff);";
      dark = sec.d + "--accent-text:color-mix(in srgb," + h + " 70%,#fff);--accent-line:" + h + ";--accent-soft:color-mix(in srgb," + h + " 20%,transparent);--accent-tint:color-mix(in srgb," + h + " 16%,#14171c);";
    }
    return ":root:root{" + light + "}:root:root[data-theme=dark]{" + dark + "}@media (prefers-color-scheme:dark){:root:root:not([data-theme]){" + dark + "}}";
  }
  function applyAccent(hex, secHex) {
    var el = document.getElementById("iam-accent"), css = accentCss(hex, secHex);
    if (!css) { if (el) el.remove(); } else { if (!el) { el = document.createElement("style"); el.id = "iam-accent"; (document.head || root).appendChild(el); } el.textContent = css; }
    root.setAttribute("data-accent", cleanAccent(hex) || "");
    root.setAttribute("data-accent2", cleanAccent(secHex) || "");
    paintLogos(cleanAccent(hex)); // the logo and the toolbar icon follow the primary only
  }
  function stored() { try { return cleanAccent(localStorage.getItem("accent")); } catch (e) { return null; } }
  function stored2() { try { return cleanAccent(localStorage.getItem("accent2")); } catch (e) { return null; } }
  // The section colour a primary gets when none is chosen (the default cyan pairs with violet).
  function pairFor(hex) { return secondaryBase(cleanAccent(hex)); }
  // Recolour the logo images (and, via the background page, the toolbar icon). The logo helper loads on demand so the first paint isn't held up.
  function paintLogos(hex) {
    var run = function () { try { import(chrome.runtime.getURL("lib/logo.js")).then(function (m) { m.paintImages(hex); }).catch(function () {}); } catch (e) {} };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
  }
  function setAccent(hex, secHex) {
    var h = cleanAccent(hex), o = cleanAccent(secHex);
    try { if (h) localStorage.setItem("accent", h); else localStorage.removeItem("accent"); } catch (e) {}
    try { if (o) localStorage.setItem("accent2", o); else localStorage.removeItem("accent2"); } catch (e) {}
    try { chrome.storage.local.set({ accent: h || null, accent2: o || null }); } catch (e) {}
    applyAccent(h, o);
  }
  window.IAMTheme = { PRESETS: PRESETS, cleanAccent: cleanAccent, onAccent: onAccent, accentCss: accentCss, applyAccent: applyAccent, setAccent: setAccent, stored: stored, stored2: stored2, pairFor: pairFor };
  var s = stored(), s2 = stored2(); if (s || s2) applyAccent(s, s2);
  addEventListener("storage", function (e) { if (e.key === "theme") apply(e.newValue); else if (e.key === "accent") applyAccent(cleanAccent(e.newValue), stored2()); else if (e.key === "accent2") applyAccent(stored(), cleanAccent(e.newValue)); });
})();
