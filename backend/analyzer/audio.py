"""Audio file chord recognition via chroma feature extraction."""

import math
from collections import Counter
from pathlib import Path
from typing import List
import numpy as np
import librosa
from scipy.signal import argrelextrema

from .chords import segment_chords, ChordEvent
from .key import detect_key, chord_to_roman, PC_NAMES
from .models import AnalysisResult, NoteSegment, KeyInfo


# Harmonic bin offsets (in CQT bins, 36 bins/octave) for harmonics 2x..6x of any fundamental
_HARMONIC_OFFSETS = tuple(round(36 * math.log2(k)) for k in range(2, 7))
# Expected harmonic strength relative to fundamental
_HARMONIC_WEIGHTS = (0.70, 0.50, 0.40, 0.30, 0.25)


def _audio_to_chroma_timeline(audio_path: str | Path,
                              hop_length: int = 512,
                              sr: int = 22050) -> tuple[np.ndarray, np.ndarray, np.ndarray, int, np.ndarray]:
    """Load an audio file and extract a chroma timeline.

    Returns:
        chroma: (n_frames, 12) numpy array
        times:  (n_frames,) numpy array — centre time of each frame in seconds
        y:      raw audio samples
        sr:     sample rate
        rms:    (n_frames,) per-frame root-mean-square energy
    """
    y, sr = librosa.load(audio_path, sr=sr, mono=True)

    chroma = librosa.feature.chroma_cqt(
        y=y, sr=sr,
        hop_length=hop_length,
        bins_per_octave=36,
        n_chroma=12,
    ).T  # shape (n_frames, 12)

    times = librosa.frames_to_time(
        np.arange(chroma.shape[0]), sr=sr, hop_length=hop_length
    )

    rms = librosa.feature.rms(y=y, hop_length=hop_length)[0]
    # Pad/trim rms to match chroma frames (librosa centers RMS but uses same hop)
    if len(rms) < chroma.shape[0]:
        rms = np.pad(rms, (0, chroma.shape[0] - len(rms)), mode="edge")
    elif len(rms) > chroma.shape[0]:
        rms = rms[:chroma.shape[0]]

    from scipy.ndimage import median_filter
    chroma = median_filter(chroma, size=(3, 1))

    return chroma.astype(np.float32), times, y, sr, rms.astype(np.float32)


def _detect_frame(frame: np.ndarray, threshold_ratio: float = 0.12,
                  max_iter: int = 12) -> list[int]:
    """Iterative peak peeling on one CQT frame.

    For each iteration: find strongest peak (a fundamental), record it,
    then subtract its harmonic template (2x..6x bin offsets, weighted by
    typical harmonic decay) from the residual spectrum. Repeat until no
    peak exceeds the threshold.

    After peeling, remove weaker note whenever two adjacent semitones are
    both detected — real chords almost never contain chromatic clusters
    within the same octave; the weaker of C3/C#3 is always spectral leakage.

    Returns sorted list of MIDI note numbers (one per pitch class — keep
    the strongest octave).
    """
    residual = frame.copy()
    fmax = frame.max()
    if fmax < 1e-10:
        return []
    abs_thresh = fmax * threshold_ratio
    found: list[tuple[int, float]] = []

    for _ in range(max_iter):
        peaks = argrelextrema(residual, np.greater, order=3)[0]
        if len(peaks) == 0:
            break
        strong = peaks[residual[peaks] > abs_thresh]
        if len(strong) == 0:
            break
        best = strong[np.argmax(residual[strong])]
        midi = 36 + int(round(best / 3))
        if 21 <= midi <= 108:
            found.append((midi, residual[best]))
        peak_value = residual[best]
        # Zero out ±3 bins (±1 semitone) — CQT spectral spread at low
        # frequencies is broad; a strong bass note bleeds 3-5 bins to either
        # side, creating phantom shoulders that look like independent peaks.
        residual[max(0, best - 3):best + 4] = 0
        # Subtract harmonic template (±3 bin spread for each harmonic)
        for offset, w in zip(_HARMONIC_OFFSETS, _HARMONIC_WEIGHTS):
            target = best + offset
            if target >= len(residual):
                continue
            expected = peak_value * w
            for o in range(-3, 4):
                t = target + o
                if 0 <= t < len(residual):
                    residual[t] = max(0.0, residual[t] - expected * (0.5 ** abs(o)))

    # Per pitch class, keep only the strongest octave
    pc_strongest: dict[int, tuple[int, float]] = {}
    for midi, mag in found:
        pc = midi % 12
        if pc not in pc_strongest or mag > pc_strongest[pc][1]:
            pc_strongest[pc] = (midi, mag)

    # Adjacent-semitone suppression: if two detected notes are only 1 semitone
    # apart, keep only the stronger one (chromatic clusters don't occur in
    # tonal music — the weaker is always spectral leakage).
    notes = sorted(pc_strongest.values(), key=lambda x: -x[1])  # sort by magnitude desc
    suppressed: list[int] = []
    for midi, mag in notes:
        # Check if any already-kept note is only 1 semitone away
        has_adjacent = any(abs(midi - k) == 1 for k in suppressed)
        if has_adjacent:
            continue
        suppressed.append(midi)

    return sorted(suppressed)


def _extract_multi_pitch(y: np.ndarray, sr: int,
                         hop_length: int = 256) -> List[NoteSegment]:
    """Extract multi-pitch notes via CQT + iterative harmonic peeling +
    centered-window temporal stability filter.

    Pipeline:
    1. CQT at 36 bins/octave gives uniform sub-semitone resolution C2-B6.
    2. Per frame: iterative peeling subtracts harmonic templates so that
       overtones of low fundamentals do not produce false detections.
    3. Centered 9-frame stability window (~104 ms) requires each note to
       appear in >= 5 of the surrounding frames before it is considered
       active. This eliminates flicker without losing real fast notes.
    """
    n_bins = 60 * 3  # 60 semitones × 3 bins each = 180 bins (C2-B6)
    bins_per_octave = 36
    fmin = librosa.midi_to_hz(36)

    C = np.abs(librosa.cqt(
        y, sr=sr, hop_length=hop_length,
        fmin=fmin, n_bins=n_bins, bins_per_octave=bins_per_octave,
    ))
    n_frames = C.shape[1]
    times = librosa.frames_to_time(np.arange(n_frames), sr=sr, hop_length=hop_length)

    # 1+2: per-frame detection with harmonic peeling
    raw_frames = [_detect_frame(C[:, t]) for t in range(n_frames)]

    # 3: centered-window stability filter
    window = 9
    half = window // 2
    min_hits = 5  # majority of the window
    smoothed: list[list[int]] = []
    for i in range(n_frames):
        start = max(0, i - half)
        end = min(n_frames, i + half + 1)
        counter: Counter = Counter()
        for j in range(start, end):
            for m in raw_frames[j]:
                counter[m] += 1
        active = sorted(m for m, c in counter.items() if c >= min_hits)
        smoothed.append(active)

    # Merge consecutive frames with identical pitch sets
    segments: list[NoteSegment] = []
    for i, midi_list in enumerate(smoothed):
        t = float(times[i])
        if segments and segments[-1].pitches == midi_list:
            segments[-1].end = t
        else:
            segments.append(NoteSegment(start=t, end=t, pitches=midi_list))

    # Drop tiny / empty segments
    segments = [s for s in segments
                if s.end - s.start >= 0.05 and len(s.pitches) > 0]

    return segments


def _extract_notes_basic_pitch(audio_path: str | Path, sr: int = 22050) -> List[NoteSegment]:
    """Extract notes using Spotify's basic-pitch neural model.

    basic-pitch is a pre-trained CNN for multi-pitch detection; it outputs clean
    note events (onset, offset, pitch, velocity) without the spectral-leakage or
    harmonic-ghosting issues of STFT/CQT-based approaches.

    Uses default basic-pitch thresholds (onset=0.5, frame=0.3). Range is
    clamped to the full 88-key piano (A0-C8, MIDI 21-108) so the frontend
    keyboard can display every detected note.
    """
    try:
        from basic_pitch.inference import predict
        from basic_pitch import ICASSP_2022_MODEL_PATH
    except ImportError:
        return []

    audio_path = str(audio_path)
    _, _, note_events = predict(
        audio_path,
        ICASSP_2022_MODEL_PATH,
    )

    if not note_events:
        return []

    # Build a note-event timeline: (start, end, pitch_list) tuples.
    # Merge consecutive identical pitch sets into segments.

    # Collect all time boundaries where the active-note set changes
    boundaries: set[float] = {0.0}
    for start, end, pitch, *_ in note_events:
        boundaries.add(round(start, 4))
        boundaries.add(round(end, 4))
    boundaries = sorted(boundaries)

    segments: list[NoteSegment] = []
    for i in range(len(boundaries) - 1):
        t0, t1 = boundaries[i], boundaries[i + 1]
        mid_t = (t0 + t1) / 2
        active_pitches = []
        for start, end, pitch, *_ in note_events:
            p = round(pitch)
            if start <= mid_t < end and 21 <= p <= 108:
                active_pitches.append(int(p))

        pitches = sorted(set(active_pitches))
        if segments and segments[-1].pitches == pitches:
            segments[-1].end = t1
        else:
            segments.append(NoteSegment(start=t0, end=t1, pitches=pitches))

    segments = [s for s in segments if s.end - s.start >= 0.02 and s.pitches]
    return segments


def analyze_audio(audio_path: str | Path) -> AnalysisResult:
    """Analyze an audio file (mp3/wav) and return chord events + note segments."""
    chroma, times, y, sr, rms = _audio_to_chroma_timeline(audio_path)

    chords = segment_chords(chroma, times, min_duration=0.5, rms=rms)

    # Try basic-pitch first; fall back to CQT-based detection
    notes = _extract_notes_basic_pitch(audio_path, sr)
    if not notes:
        notes = _extract_multi_pitch(y, sr)

    # Detect key and stamp Roman numerals onto chords
    key_root, key_mode, key_conf = detect_key(chords)
    key_info = KeyInfo(
        root_pc=key_root,
        root_name=PC_NAMES[key_root],
        mode=key_mode,
        confidence=key_conf,
    )
    for c in chords:
        c.roman = chord_to_roman(c.root_pc, c.quality, key_root, key_mode)

    # Label inversions using note data (has octave info that chroma lacks)
    from .chords import label_inversions
    label_inversions(chords, notes)

    duration = float(times[-1]) if len(times) > 0 else 0.0

    return AnalysisResult(
        duration=duration,
        chords=chords,
        notes=notes,
        source_type="audio",
        key=key_info,
    )
