import { useMemo } from "react";

// Full 88-key piano: A0 (MIDI 21) to C8 (MIDI 108)
const LOWEST_MIDI = 21;
const HIGHEST_MIDI = 108;
const MELODY_SPLIT = 60; // C4 = middle C, standard left/right hand divide

const WHITE_PC = new Set([0, 2, 4, 5, 7, 9, 11]);

// White keys list
const whiteMidis = [];
for (let midi = LOWEST_MIDI; midi <= HIGHEST_MIDI; midi++) {
  if (WHITE_PC.has(midi % 12)) whiteMidis.push(midi);
}
const WHITE_COUNT = whiteMidis.length; // 52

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

// Clamp notes that fall outside the displayed range to the nearest octave,
// so rare extreme MIDI events still show as activity instead of vanishing.
function clampToRange(midi) {
  if (midi < LOWEST_MIDI) {
    let m = midi;
    while (m < LOWEST_MIDI) m += 12;
    return m;
  }
  if (midi > HIGHEST_MIDI) {
    let m = midi;
    while (m > HIGHEST_MIDI) m -= 12;
    return m;
  }
  return midi;
}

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
      for (const p of seg.pitches) active.add(clampToRange(p));
    }
    return active;
  }, [notes, currentTime]);

  return (
    <div className="piano-section">
      <div className="piano-scroll">
        <div
          className="piano"
          style={{ "--white-count": WHITE_COUNT }}
        >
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
