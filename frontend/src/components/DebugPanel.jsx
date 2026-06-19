import { useMemo, useEffect, useRef } from "react";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const MELODY_SPLIT = 60; // C4
const USER_SCROLL_HOLD_MS = 2500;

function midiToName(midi) {
  const name = NOTE_NAMES[midi % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

function pitchRole(midi) {
  return midi >= MELODY_SPLIT ? "melody" : "harmony";
}

function findCurrentChord(chords, currentTime) {
  if (!chords || chords.length === 0) return null;
  for (const c of chords) {
    if (currentTime >= c.start && currentTime < c.end) return c;
  }
  return null;
}

function findActiveNotes(notes, currentTime) {
  if (!notes || notes.length === 0) return [];
  for (const seg of notes) {
    if (currentTime >= seg.start && currentTime < seg.end) return seg.pitches;
  }
  return [];
}

export default function DebugPanel({ notes, chords, currentTime, duration, onSeek }) {
  const listRef = useRef(null);
  const userScrolledAtRef = useRef(0);
  const userInteractingRef = useRef(false);
  const lastCenteredIdxRef = useRef(-1);

  const activePitches = useMemo(
    () => findActiveNotes(notes, currentTime),
    [notes, currentTime]
  );
  const currentChord = useMemo(
    () => findCurrentChord(chords, currentTime),
    [chords, currentTime]
  );

  // Auto-scroll the All chords list so the current chord stays centered.
  // Defers to manual scrolling for 2.5s after the user touches the list.
  useEffect(() => {
    const el = listRef.current;
    if (!el || chords.length === 0) return;
    if (performance.now() - userScrolledAtRef.current < USER_SCROLL_HOLD_MS) return;

    const idx = chords.findIndex(
      (c) => currentTime >= c.start && currentTime < c.end
    );
    if (idx < 0) return;
    if (idx === lastCenteredIdxRef.current) return;
    const row = el.children[idx];
    if (!row) return;

    // Use viewport geometry instead of offsetTop: offsetTop can be relative to
    // a different offsetParent and may point at the wrong chord after scrolling.
    const listRect = el.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const rowMidInList = rowRect.top - listRect.top + rowRect.height / 2;
    const target = el.scrollTop + rowMidInList - el.clientHeight / 2;
    const maxScroll = el.scrollHeight - el.clientHeight;
    lastCenteredIdxRef.current = idx;
    el.scrollTo({
      top: Math.max(0, Math.min(target, maxScroll)),
      behavior: "smooth",
    });
  }, [currentTime, chords]);

  // Detect real user interaction. Do not treat programmatic scrollTo() events as
  // manual scrolling, otherwise auto-follow immediately pauses itself.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;

    const markUserScroll = () => {
      userScrolledAtRef.current = performance.now();
      lastCenteredIdxRef.current = -1;
    };
    const onPointerDown = () => {
      userInteractingRef.current = true;
      markUserScroll();
    };
    const onPointerUp = () => {
      userInteractingRef.current = false;
      markUserScroll();
    };
    const onScroll = () => {
      if (userInteractingRef.current) markUserScroll();
    };

    el.addEventListener("wheel", markUserScroll, { passive: true });
    el.addEventListener("touchmove", markUserScroll, { passive: true });
    el.addEventListener("pointerdown", onPointerDown, { passive: true });
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointerup", onPointerUp);

    return () => {
      el.removeEventListener("wheel", markUserScroll);
      el.removeEventListener("touchmove", markUserScroll);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  return (
    <div className="debug-panel">
      <div className="debug-header">
        <span className="debug-title">Chord Analysis</span>
        <span className="debug-time">
          {currentTime.toFixed(2)}s / {duration.toFixed(1)}s
        </span>
      </div>

      <div className="debug-cols">
        {/* 当前和弦 */}
        <div className="debug-card">
          <div className="debug-label">Current</div>
          <div className="debug-chord">
            {currentChord ? (
              <>
                {currentChord.label}
                {currentChord.roman && (
                  <span className="debug-chord-roman">{currentChord.roman}</span>
                )}
              </>
            ) : "--"}
          </div>
          <div className="debug-sub">
            {currentChord
              ? `${currentChord.start.toFixed(1)}s - ${currentChord.end.toFixed(1)}s`
              : " "}
          </div>
        </div>

        {/* 当前音高 */}
        <div className="debug-card">
          <div className="debug-label">Pitches ({activePitches.length})</div>
          <div className="debug-pitches">
            {activePitches.length > 0
              ? activePitches.map((midi, i) => (
                  <span
                    key={i}
                    className={`debug-pitch-tag ${pitchRole(midi)}`}
                  >
                    {midiToName(midi)}
                  </span>
                ))
              : <span className="debug-pitch-empty">--</span>}
          </div>
          <div className="debug-sub">
            {activePitches.length > 0
              ? `MIDI: [${activePitches.join(", ")}]`
              : " "}
          </div>
        </div>
      </div>

      {/* 和弦列表 — click to seek */}
      <div className="debug-segments">
        <div className="debug-label">All chords</div>
        <div className="debug-segment-list" ref={listRef}>
          {chords.map((c, i) => {
            const isCurrent = currentTime >= c.start && currentTime < c.end;
            return (
              <div
                key={i}
                className={`debug-segment-row chord-row${isCurrent ? " current" : ""}`}
                onClick={() => onSeek?.(c.start)}
                title={`Jump to ${c.start.toFixed(1)}s — ${c.label}${c.roman ? " (" + c.roman + ")" : ""}`}
              >
                <span className="debug-seg-time">
                  {c.start.toFixed(1)}s
                </span>
                <span className="debug-seg-name">
                  {c.label}
                  {c.roman && <span className="debug-chord-roman"> {c.roman}</span>}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
