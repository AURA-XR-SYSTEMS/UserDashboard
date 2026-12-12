// Theme: follows the operating system until the person picks Light or Dark.
// The choice is stored as "light" | "dark"; no entry means "system".
// The inline script in each page's <head> applies a stored choice before paint.
const KEY = "aura-theme";
const ICONS = {
  system: "M3 4h18v12H3zM8 20h8M12 16v4",
  light: "M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  dark: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
};
const LABELS = { system: "System", light: "Light", dark: "Dark" };

export function themePref() {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

export function setThemePref(pref) {
  const root = document.documentElement;
  try {
    if (pref === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, pref);
  } catch {}
  if (pref === "system") delete root.dataset.theme;
  else root.dataset.theme = pref;
  document.querySelectorAll("[data-theme-switch]").forEach(sync);
}

function sync(group) {
  const pref = themePref();
  group.querySelectorAll("[data-theme-value]").forEach((b) =>
    b.setAttribute("aria-checked", String(b.dataset.themeValue === pref))
  );
}

/** Icon switch (sidebar, sign-in corner) or labelled switch (Profile). */
export function themeSwitchHTML({ labels = false } = {}) {
  const buttons = Object.keys(ICONS)
    .map((k) =>
      labels
        ? `<button type="button" role="radio" data-theme-value="${k}">${LABELS[k]}</button>`
        : `<button type="button" role="radio" data-theme-value="${k}" aria-label="${LABELS[k]} theme" title="${LABELS[k]}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[k]}"/></svg></button>`
    )
    .join("");
  return `<div class="seg${labels ? " text" : ""}" role="radiogroup" aria-label="Theme" data-theme-switch>${buttons}</div>`;
}

export function bindThemeSwitches(scope = document) {
  scope.querySelectorAll("[data-theme-switch]").forEach((group) => {
    if (group.dataset.bound) return;
    group.dataset.bound = "1";
    sync(group);
    group.addEventListener("click", (e) => {
      const b = e.target.closest("[data-theme-value]");
      if (b) setThemePref(b.dataset.themeValue);
    });
  });
}
