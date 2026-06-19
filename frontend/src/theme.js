export const THEMES = [
  { id: "dark",  name: "Dark",  swatchAccent: "oklch(0.72 0.11 72)", swatchBg: "oklch(0.18 0.010 75)" },
  { id: "light", name: "Light", swatchAccent: "oklch(0.58 0.10 70)", swatchBg: "oklch(0.93 0.012 78)" },
];

const STORAGE_KEY = "chordec-theme";

export function getInitialTheme() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && THEMES.some((t) => t.id === stored)) return stored;
  } catch {
    // localStorage may be unavailable in restricted contexts.
  }
  return "dark";
}

export function applyTheme(id) {
  const safeId = THEMES.some((t) => t.id === id) ? id : "dark";
  document.documentElement.setAttribute("data-theme", safeId);
  try {
    localStorage.setItem(STORAGE_KEY, safeId);
  } catch {
    // Persisting the theme is best-effort only.
  }
}

// Apply at module load so first paint already uses the chosen theme,
// preventing a flash of the default palette before React mounts.
applyTheme(getInitialTheme());
