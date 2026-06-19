"""Chord template library and matching algorithm."""

import numpy as np
from dataclasses import dataclass
from typing import List

# Pitch class names for root/spelling
PC_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
ENHARMONIC = {"C#": "Db", "D#": "Eb", "F#": "Gb", "G#": "Ab", "A#": "Bb"}

# Chord quality templates as pitch-class intervals (semitones from root)
CHORD_TEMPLATES: dict[str, tuple[int, ...]] = {
    # Triads
    "maj": (0, 4, 7),
    "min": (0, 3, 7),
    "dim": (0, 3, 6),
    "aug": (0, 4, 8),
    # Sevenths
    "7": (0, 4, 7, 10),
    "maj7": (0, 4, 7, 11),
    "min7": (0, 3, 7, 10),
    "dim7": (0, 3, 6, 9),
    "minmaj7": (0, 3, 7, 11),
    "m7b5": (0, 3, 6, 10),
    "aug7": (0, 4, 8, 10),
    "augmaj7": (0, 4, 8, 11),
    # Suspended
    "sus2": (0, 2, 7),
    "sus4": (0, 5, 7),
    "7sus4": (0, 5, 7, 10),
    # Sixths
    "6": (0, 4, 7, 9),
    "min6": (0, 3, 7, 9),
    # Add / extensions
    "add9": (0, 4, 7, 14),
    "minadd9": (0, 3, 7, 14),
    # Power chord
    "5": (0, 7),
}

# Quality name → display abbreviation
QUALITY_ABBREV: dict[str, str] = {
    "maj": "", "min": "m", "dim": "dim", "aug": "aug",
    "7": "7", "maj7": "maj7", "min7": "m7", "dim7": "dim7",
    "minmaj7": "m(maj7)", "m7b5": "m7b5", "aug7": "aug7", "augmaj7": "aug(maj7)",
    "sus2": "sus2", "sus4": "sus4", "7sus4": "7sus4",
    "6": "6", "min6": "m6",
    "add9": "add9", "minadd9": "madd9",
    "5": "5",
}

# Map intervals to binary pitch-class vectors
def _intervals_to_pc_vector(intervals: tuple[int, ...]) -> np.ndarray:
    """Convert semitone intervals from root into a 12-dim binary pitch-class vector."""
    vec = np.zeros(12, dtype=np.float32)
    for iv in intervals:
        pc = iv % 12
        vec[pc] = 1.0
    return vec

# Pre-compute template vectors for all 12 roots × all quality types
TEMPLATE_VECTORS: dict[tuple[int, str], np.ndarray] = {}  # (root_pc, quality) → 12d vector
TEMPLATE_LABELS: dict[tuple[int, str], str] = {}  # (root_pc, quality) → "C#m7" style label

for _root in range(12):
    for _qual, _intervals in CHORD_TEMPLATES.items():
        shifted = tuple((iv + _root) % 12 for iv in _intervals)
        vec = _intervals_to_pc_vector(shifted)
        key = (_root, _qual)
        TEMPLATE_VECTORS[key] = vec
        root_name = PC_NAMES[_root]
        suffix = QUALITY_ABBREV[_qual]
        TEMPLATE_LABELS[key] = f"{root_name}{suffix}"

# Normalise all template vectors
for _key in TEMPLATE_VECTORS:
    v = TEMPLATE_VECTORS[_key]
    norm = np.linalg.norm(v)
    if norm > 0:
        TEMPLATE_VECTORS[_key] = v / norm


@dataclass
class ChordEvent:
    """A chord detected over a time segment."""
    start: float       # seconds
    end: float         # seconds
    label: str         # e.g. "Am7", "C/E"
    root_pc: int       # 0-11
    quality: str       # e.g. "min7"
    confidence: float  # 0-1
    roman: str = ""    # Roman numeral relative to song key, e.g. "vi7"
    bass_pc: int | None = None  # bass note pitch class (0-11), None if root position


# Prior penalty for power chords — they're mostly an artifact of weak thirds in
# chroma representations, not actual power chords.  Triads are far more common.
POWER_CHORD_BIAS = -0.15

# Two-note or otherwise sparse templates that need a prior nudge
_SPARSE_QUALITIES = {"5", "6", "min6", "dim"}


def match_chroma(chroma: np.ndarray) -> tuple[str, int, str, float]:
    """Match a 12-dim chroma vector against all templates. Returns (label, root_pc, quality, confidence).

    Uses raw dot product against L2-normalised templates.  Sparse templates
    (power chords, sixths) receive a small prior penalty since recordings
    rarely contain true power chords — they're usually triads with weak thirds.
    """
    vec = np.asarray(chroma, dtype=np.float32).flatten()
    assert len(vec) == 12, f"Expected 12-dim chroma, got {len(vec)}"

    best = ("N.C.", -1, "none", -999.0)
    for (root_pc, qual), tpl in TEMPLATE_VECTORS.items():
        sim = float(np.dot(vec, tpl))
        if qual in _SPARSE_QUALITIES:
            sim += POWER_CHORD_BIAS
        if sim > best[3]:
            best = (TEMPLATE_LABELS[(root_pc, qual)], root_pc, qual, sim)

    return best


def match_chroma_all(chroma: np.ndarray) -> tuple[np.ndarray, list[str]]:
    """Match a 12-dim chroma vector against all templates.

    Returns (scores, labels) where scores has one value per template,
    labels is parallel list of chord label strings.
    """
    vec = np.asarray(chroma, dtype=np.float32).flatten()

    scores = np.empty(len(TEMPLATE_VECTORS), dtype=np.float32)
    labels: list[str] = []
    for i, ((root_pc, qual), tpl) in enumerate(TEMPLATE_VECTORS.items()):
        sim = float(np.dot(vec, tpl))
        if qual in _SPARSE_QUALITIES:
            sim += POWER_CHORD_BIAS
        scores[i] = sim
        labels.append(TEMPLATE_LABELS[(root_pc, qual)])
    return scores, labels


_STATE_KEYS = list(TEMPLATE_VECTORS.keys())
_N_STATES = len(_STATE_KEYS)
_STATE_IDX = {k: i for i, k in enumerate(_STATE_KEYS)}

# HMM transition matrix built once at import time
def _build_hmm_transition() -> np.ndarray:
    trans = np.zeros((_N_STATES, _N_STATES), dtype=np.float32)
    for i, (r1, q1) in enumerate(_STATE_KEYS):
        for j, (r2, q2) in enumerate(_STATE_KEYS):
            if i == j:
                score = 4.0
            else:
                dist = min((r1 - r2) % 12, (r2 - r1) % 12)
                if dist == 0:
                    score = 0.05  # same root, different quality
                elif dist in (5, 7):
                    score = 0.5  # fourth/fifth — most common motion
                elif dist in (3, 4, 8, 9):
                    score = 0.2  # thirds, sixths — diatonic
                else:
                    score = 0.05
            trans[i, j] = score
    trans_prob = trans / trans.sum(axis=1, keepdims=True)
    return np.log(trans_prob + 1e-10)

_TRANS_LOGPROB = _build_hmm_transition()


def _viterbi_decode(emission_scores: np.ndarray) -> list[int]:
    """Viterbi decoding of the most likely state sequence.

    emission_scores: (n_frames, n_states) — similarity per frame per state
    Returns list of state indices, length n_frames.
    """
    n_frames, n_states = emission_scores.shape
    eps = 1e-10
    emission_logprob = np.log(np.maximum(emission_scores, eps))

    viterbi = np.zeros((n_frames, n_states), dtype=np.float32)
    backptr = np.zeros((n_frames, n_states), dtype=np.int32)

    viterbi[0] = emission_logprob[0]

    for t in range(1, n_frames):
        scores = viterbi[t - 1][:, None] + _TRANS_LOGPROB  # (S, S)
        viterbi[t] = emission_logprob[t] + scores.max(axis=0)
        backptr[t] = scores.argmax(axis=0)

    path = [0] * n_frames
    path[-1] = int(np.argmax(viterbi[-1]))
    for t in range(n_frames - 2, -1, -1):
        path[t] = int(backptr[t + 1, path[t + 1]])

    return path


def segment_chords(chroma_frames: np.ndarray, times: np.ndarray,
                   min_duration: float = 0.3,
                   rms: np.ndarray | None = None,
                   silence_rms: float = 0.01) -> List[ChordEvent]:
    """Match chord on each chroma frame, decode with HMM Viterbi, then merge.

    chroma_frames: shape (n_frames, 12)
    times: shape (n_frames,) — time in seconds of each frame centre
    rms: optional (n_frames,) per-frame RMS energy. Frames below silence_rms
         are tagged "N.C." (No Chord) and dropped from the output.
    """
    n_frames = len(times)
    if n_frames == 0:
        return []

    # Per-frame emission scores for all states
    emission = np.empty((n_frames, _N_STATES), dtype=np.float32)
    for t in range(n_frames):
        scores, _labels = match_chroma_all(chroma_frames[t])
        emission[t] = scores

    # Viterbi decoding finds the best state sequence
    path = _viterbi_decode(emission)

    # Convert to ChordEvents
    raw: list[ChordEvent] = []
    for t in range(n_frames):
        if rms is not None and rms[t] < silence_rms:
            # Silent frame: emit N.C. so the post-filter drops it
            raw.append(ChordEvent(start=float(times[t]), end=float(times[t]),
                                  label="N.C.", root_pc=-1, quality="none",
                                  confidence=0.0))
            continue
        state_idx = path[t]
        root_pc, qual = _STATE_KEYS[state_idx]
        label = TEMPLATE_LABELS[(root_pc, qual)]
        conf = float(emission[t, state_idx])
        raw.append(ChordEvent(start=float(times[t]), end=float(times[t]),
                              label=label, root_pc=root_pc,
                              quality=qual, confidence=conf))

    # Merge consecutive same-chord events
    merged: list[ChordEvent] = []
    for ev in raw:
        if merged and merged[-1].label == ev.label:
            merged[-1].end = ev.end
            if ev.confidence > merged[-1].confidence:
                merged[-1].confidence = ev.confidence
        else:
            merged.append(ChordEvent(
                start=ev.start, end=ev.end,
                label=ev.label, root_pc=ev.root_pc,
                quality=ev.quality, confidence=ev.confidence,
            ))

    # Filter out short segments and N.C.
    merged = [e for e in merged
              if e.end - e.start >= min_duration and e.label != "N.C."]

    return merged


def label_inversions(chords: List[ChordEvent],
                     notes: List["NoteSegment"]) -> None:
    """Annotate chord labels with inversion information based on detected bass notes.

    Uses the multi-pitch note data (which carries octave information) to
    determine the lowest (bass) note during each chord segment.  If the bass
    is not the root, appends a slash-bass suffix (e.g. "C/E", "Am7/G").

    Chords are mutated in-place: ``label``, ``bass_pc``, and (if the bass
    changes the chord identity) ``roman`` are updated.
    """
    from .models import NoteSegment  # late import to avoid circular dependency

    if not notes or not chords:
        return

    for chord in chords:
        if chord.root_pc < 0:
            continue

        intervals = CHORD_TEMPLATES.get(chord.quality)
        if intervals is None:
            continue

        # Collect the lowest MIDI pitch from every note segment that overlaps
        # this chord.  Use the median bass note to be robust against brief
        # passing tones.
        bass_candidates: list[int] = []
        for seg in notes:
            if not seg.pitches:
                continue
            # Overlap check
            if seg.start < chord.end and seg.end > chord.start:
                bass_candidates.append(min(seg.pitches))

        if not bass_candidates:
            continue

        bass_candidates.sort()
        bass_midi = bass_candidates[len(bass_candidates) // 2]  # median
        bass_pc = bass_midi % 12

        # Chord tones (pitch classes) for this chord
        chord_tones = {(chord.root_pc + iv) % 12 for iv in intervals}

        if bass_pc == chord.root_pc:
            # Root position — nothing to change
            chord.bass_pc = chord.root_pc
            continue

        if bass_pc not in chord_tones:
            # Bass note is not a chord tone — skip (could be a passing /
            # pedal tone).  We still record it for the frontend.
            chord.bass_pc = bass_pc
            continue

        # Valid inversion
        bass_name = PC_NAMES[bass_pc]
        chord.bass_pc = bass_pc
        chord.label = f"{chord.label}/{bass_name}"

        # Append bass to Roman numeral as well, e.g. "I/3" → "I/E"
        if chord.roman:
            chord.roman = f"{chord.roman}/{bass_name}"
