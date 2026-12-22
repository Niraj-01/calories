// Runs before first paint so a dark-mode user never sees a white flash.
(function () {
  var choice = null;
  try { choice = localStorage.getItem("calo:theme"); } catch (e) {}
  var mq = window.matchMedia("(prefers-color-scheme: dark)");
  function apply() {
    var dark = choice === "dark" || (choice !== "light" && mq.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#111110" : "#F6F5F1");
  }
  apply();
  document.addEventListener("DOMContentLoaded", apply);
  mq.addEventListener("change", apply);
  window.__setTheme = function (next) {
    choice = next;
    try { next === "system" ? localStorage.removeItem("calo:theme") : localStorage.setItem("calo:theme", next); } catch (e) {}
    apply();
  };
})();
