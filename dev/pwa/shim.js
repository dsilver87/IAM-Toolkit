// Lets IAM Toolkit run as a web page (PWA): stands in for the few extension APIs the pages use.
// chrome.storage.local (kept in localStorage, with onChanged), chrome.runtime.getManifest / getURL and chrome.tabs.create. In the real extension this file is not loaded.
(function () {
  if (window.chrome && chrome.storage && chrome.storage.local) return;
  var KEY = "iamtoolkit.store", VERSION = "__VERSION__";
  var read = function () { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } };
  var write = function (o) { localStorage.setItem(KEY, JSON.stringify(o)); };
  var copy = function (v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); };
  var listeners = [];
  var emit = function (changes) { if (Object.keys(changes).length) listeners.slice().forEach(function (f) { try { f(changes, "local"); } catch (e) {} }); };
  var done = function (value, cb) { var p = Promise.resolve(value); if (typeof cb === "function") p.then(cb); return p; };
  var local = {
    get: function (keys, cb) {
      var o = read(), out = {};
      if (keys == null) out = copy(o);
      else if (typeof keys === "string") { if (keys in o) out[keys] = copy(o[keys]); }
      else if (Array.isArray(keys)) keys.forEach(function (k) { if (k in o) out[k] = copy(o[k]); });
      else Object.keys(keys).forEach(function (k) { out[k] = k in o ? copy(o[k]) : keys[k]; });
      return done(out, cb);
    },
    set: function (items, cb) {
      var o = read(), changes = {};
      Object.keys(items).forEach(function (k) { var nv = copy(items[k]); changes[k] = { oldValue: o[k], newValue: nv }; o[k] = nv; });
      write(o); emit(changes); return done(undefined, cb);
    },
    remove: function (keys, cb) {
      var o = read(), changes = {};
      [].concat(keys).forEach(function (k) { if (k in o) { changes[k] = { oldValue: o[k] }; delete o[k]; } });
      write(o); emit(changes); return done(undefined, cb);
    },
    clear: function (cb) { var o = read(), changes = {}; Object.keys(o).forEach(function (k) { changes[k] = { oldValue: o[k] }; }); write({}); emit(changes); return done(undefined, cb); },
  };
  // another tab or window of the app changed something
  addEventListener("storage", function (e) {
    if (e.key !== KEY) return;
    var a = {}, b = {}, changes = {};
    try { a = JSON.parse(e.oldValue || "{}"); } catch (x) {} try { b = JSON.parse(e.newValue || "{}"); } catch (x) {}
    Object.keys(Object.assign({}, a, b)).forEach(function (k) { if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) changes[k] = { oldValue: a[k], newValue: b[k] }; });
    emit(changes);
  });
  window.chrome = {
    storage: { local: local, onChanged: { addListener: function (f) { listeners.push(f); }, removeListener: function (f) { listeners = listeners.filter(function (x) { return x !== f; }); } } },
    runtime: { getManifest: function () { return { version: VERSION, version_name: VERSION, name: "IAM Toolkit" }; }, getURL: function (p) { return new URL(p, document.baseURI).href; } },
    tabs: { create: function (o) { window.open(o.url, "_blank"); return Promise.resolve({}); } },
  };
  // Offline use: the service worker keeps the app's files.
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
})();
