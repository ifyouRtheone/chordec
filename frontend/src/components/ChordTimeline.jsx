import { useRef, useEffect, useMemo } from "react";

// Pixels per second when the timeline auto-expands to be scrollable.
// Anything shorter than ~ container_width / PX_PER_SEC fits without scroll.
const PX_PER_SEC = 10;

// How long to leave the user alone after they manually scroll, before
// auto-following the playhead again. Long enough to feel non-intrusive,
// short enough that playback eventually re-centers.
const USER_SCROLL_HOLD_MS = 3000;

export default function ChordTimeline({ chords, duration, currentTime, onSeek }) {
  const containerRef = useRef(null);
  const scrollRef = useRef(null);
  // Tracks whether the most recent scrollLeft change came from the
  // auto-follow effect itself. Without this we can't tell user scrolls
  // apart from our own and the two end up fighting each other.
  const programmaticScrollRef = useRef(false);
  // Timestamp (ms) of last user-initiated scroll. While inside
  // USER_SCROLL_HOLD_MS the auto-follow effect stays out of the way.
  const userScrollAtRef = useRef(0);

  const handleClick = (e) => {
    if (!containerRef.current || !duration) return;
    const rect = containerRef.current.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    onSeek(ratio * duration);
  };

  // Detect manual scroll vs. our own programmatic scroll.
  useEffect(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl) return;
    const onScroll = () => {
      if (programmaticScrollRef.current) {
        programmaticScrollRef.current = false;
        return;
      }
      userScrollAtRef.current = performance.now();
    };
    scrollEl.addEventListener("scroll", onScroll, { passive: true });
    return () => scrollEl.removeEventListener("scroll", onScroll);
  }, []);

  // Auto-scroll the timeline so the playhead stays visible. Only nudges
  // when the playhead approaches the viewport edge — and stays out of
  // the way for USER_SCROLL_HOLD_MS after a manual scroll so dragging
  // the scrollbar doesn't spring back.
  useEffect(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl || !duration) return;
    if (performance.now() - userScrollAtRef.current < USER_SCROLL_HOLD_MS) {
      return;
    }
    const totalWidth = scrollEl.scrollWidth;
    if (totalWidth <= scrollEl.clientWidth) return; // no scroll needed
    const playheadX = (currentTime / duration) * totalWidth;
    const visibleStart = scrollEl.scrollLeft;
    const visibleEnd = visibleStart + scrollEl.clientWidth;
    const margin = 80;
    let target = null;
    if (playheadX < visibleStart + margin) {
      target = Math.max(0, playheadX - margin);
    } else if (playheadX > visibleEnd - margin) {
      target = playheadX - scrollEl.clientWidth + margin;
    }
    if (target != null && Math.abs(target - scrollEl.scrollLeft) > 1) {
      programmaticScrollRef.current = true;
      scrollEl.scrollLeft = target;
    }
  }, [currentTime, duration]);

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

  // Build the tick list up front so we can flag the first/last entries
  // for special alignment (avoids labels being clipped at the edges).
  const ticks = [];
  for (let i = 0; i * 10 <= duration; i++) {
    ticks.push(i * 10);
  }
  const lastTickIdx = ticks.length - 1;

  return (
    <div className="timeline-scroll" ref={scrollRef}>
      <div
        className="timeline"
        ref={containerRef}
        onClick={handleClick}
        style={{ minWidth: `max(100%, ${Math.ceil(duration * PX_PER_SEC)}px)` }}
      >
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
          {ticks.map((t, i) => {
            const left = (t / duration) * 100;
            const edgeClass =
              i === 0 ? "first" : i === lastTickIdx ? "last" : "";
            return (
              <span
                key={i}
                className={`timeline-tick ${edgeClass}`}
                style={{ left: `${left}%` }}
              >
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
