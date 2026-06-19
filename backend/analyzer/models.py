"""Shared data models for the chord analysis API."""

from dataclasses import dataclass, field
from typing import List, Optional
from .chords import ChordEvent


@dataclass
class NoteSegment:
    """A segment of time where a particular set of pitches is active."""
    start: float
    end: float
    pitches: list[int]  # MIDI note numbers


@dataclass
class KeyInfo:
    """Detected key of the piece."""
    root_pc: int       # 0-11
    root_name: str     # e.g. "C", "A"
    mode: str          # "major" | "minor"
    confidence: float  # Pearson correlation in [-1, 1]


@dataclass
class AnalysisResult:
    """Full analysis result returned to frontend."""
    duration: float
    chords: List[ChordEvent]
    notes: List[NoteSegment] = field(default_factory=list)
    source_type: str = ""
    key: Optional[KeyInfo] = None

    def to_dict(self) -> dict:
        return {
            "duration": self.duration,
            "source_type": self.source_type,
            "key": (
                {
                    "root_pc": self.key.root_pc,
                    "root_name": self.key.root_name,
                    "mode": self.key.mode,
                    "confidence": round(self.key.confidence, 3),
                }
                if self.key else None
            ),
            "chords": [
                {
                    "start": round(e.start, 2),
                    "end": round(e.end, 2),
                    "label": e.label,
                    "roman": e.roman,
                    "confidence": round(e.confidence, 3),
                    **({"bass_pc": e.bass_pc} if e.bass_pc is not None else {}),
                }
                for e in self.chords
            ],
            "notes": [
                {
                    "start": round(n.start, 2),
                    "end": round(n.end, 2),
                    "pitches": n.pitches,
                }
                for n in self.notes
            ],
        }
