import { useEffect, useRef, useState } from "react";

const THEMES = [
  { id: "amber",  name: "Amber Studio", swatchAccent: "oklch(0.74 0.17 75)",   swatchBg: "oklch(0.175 0.008 75)" },
  { id: "slate",  name: "Slate Night",  swatchAccent: "oklch(0.74 0.14 225)",  swatchBg: "oklch(0.205 0.018 245)" },
  { id: "plum",   name: "Plum Velvet",  swatchAccent: "oklch(0.78 0.15 60)",   swatchBg: "oklch(0.215 0.030 355)" },
  { id: "forest", name: "Forest",       swatchAccent: "oklch(0.78 0.16 85)",   swatchBg: "oklch(0.198 0.020 155)" },
];

const STORAGE_KEY = "chordec-theme";

export function getInitialTheme() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && THEMES.some((t) => t.id === stored)) return stored;
  } catch {}
  return "amber";
}

export function applyTheme(id) {
  document.documentElement.setAttribute("data-theme", id);
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {}
}

// Apply at module load so first paint already uses the chosen theme,
// preventing a flash of the default amber palette before React mounts.
applyTheme(getInitialTheme());

export default function ThemePicker({ theme, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = THEMES.find((t) => t.id === theme) ?? THEMES[0];

  return (
    <div className="theme-picker" ref={ref}>
      <button
        className="theme-picker-btn"
        onClick={() => setOpen((o) => !o)}
        title={`Theme: ${current.name}`}
        aria-label="Change theme"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span
          className="theme-swatch"
          style={{
            background: `linear-gradient(135deg, ${current.swatchBg} 0%, ${current.swatchBg} 50%, ${current.swatchAccent} 50%, ${current.swatchAccent} 100%)`,
          }}
        />
      </button>

      {open && (
        <div className="theme-menu" role="listbox">
          {THEMES.map((t) => (
            <button
              key={t.id}
              role="option"
              aria-selected={t.id === theme}
              className={`theme-option ${t.id === theme ? "active" : ""}`}
              onClick={() => {
                onChange(t.id);
                setOpen(false);
              }}
            >
              <span
                className="theme-swatch"
                style={{
                  background: `linear-gradient(135deg, ${t.swatchBg} 0%, ${t.swatchBg} 50%, ${t.swatchAccent} 50%, ${t.swatchAccent} 100%)`,
                }}
              />
              <span className="theme-name">{t.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
