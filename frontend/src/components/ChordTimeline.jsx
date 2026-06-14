import { useRef, useEffect, useMemo } from "react";

export default function ChordTimeline({ chords, duration, currentTime, onSeek }) {
  const containerRef = useRef(null);

  const handleClick = (e) => {
    if (!containerRef.current || !duration) return;
    const rect = containerRef.current.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    onSeek(ratio * duration);
  };

  const colorMap = useMemo(() => {
    const colors = [
      "#6366f1", "#8b5cf6", "#a855f7", "#d946ef",
      "#ec4899", "#f43f5e", "#ef4444", "#f97316",
      "#eab308", "#22c55e", "#14b8a6", "#06b6d4",
    ];
    const map = {};
    let idx = 0;
    chords.forEach((c) => {
      if (!(c.label in map)) {
        map[c.label] = colors[idx % colors.length];
        idx++;
      }
    });
    return map;
  }, [chords]);

  if (!duration || chords.length === 0) {
    return <div className="timeline empty">No chords detected</div>;
  }

  return (
    <div className="timeline-scroll">
      <div className="timeline" ref={containerRef} onClick={handleClick}>
        {/* Blocks */}
        <div className="timeline-blocks">
          {chords.map((c, i) => {
            const left = (c.start / duration) * 100;
            const width = ((c.end - c.start) / duration) * 100;
            return (
              <div
                key={i}
                className={`timeline-block ${currentTime >= c.start && currentTime < c.end ? "active" : ""}`}
                style={{
                  left: `${left}%`,
                  width: `${Math.max(width, 0.5)}%`,
                  backgroundColor: colorMap[c.label],
                }}
                title={`${c.label}${c.roman ? " (" + c.roman + ")" : ""} (${c.start.toFixed(1)}s - ${c.end.toFixed(1)}s)`}
              >
                <span className="timeline-label">{c.label}</span>
              </div>
            );
          })}
        </div>

        {/* Playhead */}
        <div
          className="timeline-playhead"
          style={{ left: `${(currentTime / duration) * 100}%` }}
        />

        {/* Time axis */}
        <div className="timeline-axis">
          {Array.from({ length: Math.ceil(duration / 10) + 1 }, (_, i) => {
            const t = i * 10;
            if (t > duration) return null;
            const left = (t / duration) * 100;
            return (
              <span key={i} className="timeline-tick" style={{ left: `${left}%` }}>
                {formatTime(t)}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}
