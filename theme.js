(function () {
  var root = document.documentElement;
  function apply(v) { if (v === "light" || v === "dark") root.setAttribute("data-theme", v); else root.removeAttribute("data-theme"); }
  try { apply(localStorage.getItem("theme")); } catch (e) {}
  addEventListener("storage", function (e) { if (e.key === "theme") apply(e.newValue); });
})();
