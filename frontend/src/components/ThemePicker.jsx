import { useEffect, useRef, useState } from "react";
import { THEMES } from "../theme";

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
