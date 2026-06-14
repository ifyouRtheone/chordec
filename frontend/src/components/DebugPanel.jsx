import { useMemo } from "react";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const MELODY_SPLIT = 60; // C4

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

function findNearbySegments(notes, currentTime, count = 8) {
  if (!notes || notes.length === 0) return Array(count).fill(null);
  let idx = notes.findIndex(
    (s) => currentTime >= s.start && currentTime < s.end
  );
  if (idx < 0) {
    idx = notes.findIndex((s) => s.start > currentTime);
    if (idx < 0) idx = notes.length - 1;
  }
  const start = Math.max(0, idx - Math.floor(count / 2));
  const slice = notes.slice(start, start + count);
  // Pad to fixed length so the list height never changes
  while (slice.length < count) slice.push(null);
  return slice;
}

export default function DebugPanel({ notes, chords, currentTime, duration }) {
  const activePitches = useMemo(
    () => findActiveNotes(notes, currentTime),
    [notes, currentTime]
  );
  const currentChord = useMemo(
    () => findCurrentChord(chords, currentTime),
    [chords, currentTime]
  );
  const nearby = useMemo(
    () => findNearbySegments(notes, currentTime, 6),
    [notes, currentTime]
  );

  return (
    <div className="debug-panel">
      <div className="debug-header">
        <span className="debug-title">Debug</span>
        <span className="debug-time">
          {currentTime.toFixed(2)}s / {duration.toFixed(1)}s
        </span>
      </div>

      <div className="debug-cols">
        {/* 当前和弦 */}
        <div className="debug-card">
          <div className="debug-label">Chord</div>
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

      {/* 附近片段列表 */}
      <div className="debug-segments">
        <div className="debug-label">Nearby note segments</div>
        <div className="debug-segment-list">
          {nearby.map((seg, i) => {
            if (!seg) {
              return (
                <div key={i} className="debug-segment-row debug-segment-empty">
                  <span className="debug-seg-time">&nbsp;</span>
                  <span className="debug-seg-notes">&nbsp;</span>
                </div>
              );
            }
            const isCurrent =
              currentTime >= seg.start && currentTime < seg.end;
            return (
              <div
                key={i}
                className={`debug-segment-row ${isCurrent ? "current" : ""}`}
              >
                <span className="debug-seg-time">
                  {seg.start.toFixed(1)}-{seg.end.toFixed(1)}
                </span>
                <span className="debug-seg-notes">
                  {seg.pitches.map((m) => (
                <span key={m} className={`debug-note ${pitchRole(m)}`}>
                  {midiToName(m)}{" "}
                </span>
              ))}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
