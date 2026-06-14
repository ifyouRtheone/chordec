import { useMemo } from "react";

const LOWEST_MIDI = 36; // C2
const HIGHEST_MIDI = 95; // B6
const MELODY_SPLIT = 60; // C4 = middle C, standard left/right hand divide

const WHITE_PC = new Set([0, 2, 4, 5, 7, 9, 11]);

// White keys list
const whiteMidis = [];
for (let midi = LOWEST_MIDI; midi <= HIGHEST_MIDI; midi++) {
  if (WHITE_PC.has(midi % 12)) whiteMidis.push(midi);
}
const WHITE_COUNT = whiteMidis.length; // 35

// Black keys with their position
const blackKeys = [];
for (let midi = LOWEST_MIDI; midi <= HIGHEST_MIDI; midi++) {
  if (WHITE_PC.has(midi % 12)) continue;
  const leftWhiteIdx = whiteMidis.indexOf(midi - 1);
  if (leftWhiteIdx < 0 || leftWhiteIdx >= WHITE_COUNT - 1) continue;
  const centerPercent = ((leftWhiteIdx + 1) / WHITE_COUNT) * 100;
  blackKeys.push({ midi, centerPercent });
}

const PERSISTENCE_MS = 250;

function roleClass(midi, active) {
  if (!active) return "";
  return midi >= MELODY_SPLIT ? "melody" : "harmony";
}

export default function PianoKeyboard({ notes, currentTime }) {
  const activeNotes = useMemo(() => {
    if (!notes || notes.length === 0) return new Set();
    const active = new Set();
    const lo = currentTime - PERSISTENCE_MS / 1000;
    const hi = currentTime + PERSISTENCE_MS / 1000;
    for (const seg of notes) {
      if (seg.end < lo) continue;
      if (seg.start > hi) break;
      for (const p of seg.pitches) active.add(p);
    }
    return active;
  }, [notes, currentTime]);

  return (
    <div className="piano-section">
      <div className="piano-scroll">
        <div className="piano">
          {/* White keys */}
          <div className="white-row">
            {whiteMidis.map((midi) => {
              const active = activeNotes.has(midi);
              return (
                <div
                  key={`w-${midi}`}
                  className={`white-key ${active ? `active ${roleClass(midi, active)}` : ""}`}
                />
              );
            })}
          </div>
          {/* Black keys */}
          {blackKeys.map(({ midi, centerPercent }) => {
            const active = activeNotes.has(midi);
            return (
              <div
                key={`b-${midi}`}
                className={`black-key ${active ? `active ${roleClass(midi, active)}` : ""}`}
                style={{ left: `${centerPercent}%` }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
