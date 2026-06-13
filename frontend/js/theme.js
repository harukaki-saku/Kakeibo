/**
 * Theme Manager - Light / Dark / Black mode.
 * Persists selection in localStorage.
 */
const Theme = (() => {
  const STORAGE_KEY = "kakeibo_theme";
  const THEMES = ["light", "dark", "black"];

  function init() {
    const saved = localStorage.getItem(STORAGE_KEY) || "light";
    apply(saved);
  }

  function apply(theme) {
    if (!THEMES.includes(theme)) theme = "light";
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(STORAGE_KEY, theme);

    // Update theme selector if present
    const selector = document.getElementById("theme-selector");
    if (selector) selector.value = theme;
  }

  function get() {
    return localStorage.getItem(STORAGE_KEY) || "light";
  }

  function toggle() {
    const current = get();
    const nextIndex = (THEMES.indexOf(current) + 1) % THEMES.length;
    apply(THEMES[nextIndex]);
  }

  // Apply immediately on script load
  init();

  return { init, apply, get, toggle, THEMES };
})();
