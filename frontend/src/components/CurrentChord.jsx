import { useMemo } from "react";

export default function CurrentChord({ chords, currentTime, isPlaying }) {
  const current = useMemo(() => {
    if (!chords || chords.length === 0) return null;
    for (let i = chords.length - 1; i >= 0; i--) {
      const c = chords[i];
      if (currentTime >= c.start && currentTime < c.end) return c;
    }
    return null;
  }, [chords, currentTime]);

  const isEmpty = !current;
  const label = current ? current.label : "--";
  const roman = current && current.roman ? current.roman : "";
  const timeText = current
    ? `${formatTime(current.start)} - ${formatTime(current.end)}`
    : "Waiting...";
  const confText = current
    ? `confidence: ${(current.confidence * 100).toFixed(0)}%`
    : " ";

  return (
    <div
      className={`current-chord ${isEmpty ? "empty" : ""} ${
        isPlaying && !isEmpty ? "active" : ""
      }`}
    >
      <span className="chord-label">{label}</span>
      {roman && <span className="chord-roman">{roman}</span>}
      <span className="chord-time">{timeText}</span>
      <span className="chord-confidence">{confText}</span>
    </div>
  );
}

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}
