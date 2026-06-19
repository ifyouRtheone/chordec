"""MIDI file parsing and chord recognition."""

from pathlib import Path
from typing import List
import numpy as np
import mido

from .chords import segment_chords, ChordEvent
from .key import detect_key, chord_to_roman, PC_NAMES
from .models import AnalysisResult, NoteSegment, KeyInfo


def _parse_midi_events(midi_path: str | Path) -> tuple[list[tuple[int, str, int, int]], int, int]:
    """Parse a MIDI file into absolute-tick events. Returns (events, tempo, ticks_per_beat)."""
    mid = mido.MidiFile(midi_path)
    tempo = 500000
    tpb = mid.ticks_per_beat

    events: list[tuple[int, str, int, int]] = []
    for track in mid.tracks:
        abs_tick = 0
        for msg in track:
            abs_tick += msg.time
            if msg.type == "set_tempo":
                tempo = msg.tempo
            elif msg.type == "note_on" and msg.velocity > 0:
                events.append((abs_tick, "on", msg.note, msg.velocity))
            elif msg.type == "note_off" or (msg.type == "note_on" and msg.velocity == 0):
                events.append((abs_tick, "off", msg.note, 0))

    events.sort(key=lambda e: e[0])
    return events, tempo, tpb


def _tick_to_second(tick: int, tempo: int, tpb: int) -> float:
    return (tick / tpb) * (tempo / 1_000_000)


def _midi_to_chroma_timeline(midi_path: str | Path, hop_length: float = 0.1) -> tuple[np.ndarray, np.ndarray]:
    """Parse a MIDI file and extract a chroma timeline."""
    events, tempo, tpb = _parse_midi_events(midi_path)
    if not events:
        return np.zeros((1, 12)), np.array([0.0])

    max_tick = events[-1][0]
    total_duration = _tick_to_second(max_tick, tempo, tpb)
    n_frames = max(1, int(total_duration / hop_length) + 1)
    chroma = np.zeros((n_frames, 12), dtype=np.float32)
    times = np.arange(n_frames) * hop_length

    active_notes: dict[int, int] = {}
    for tick, etype, note, velocity in events:
        sec = _tick_to_second(tick, tempo, tpb)
        frame = int(sec / hop_length)
        pc = note % 12
        if etype == "on":
            active_notes[note] = frame
        elif etype == "off" and note in active_notes:
            start_frame = active_notes.pop(note)
            end_frame = min(frame, n_frames)
            if end_frame > start_frame:
                chroma[start_frame:end_frame, pc] += 1.0

    chroma = np.clip(chroma, 0, 3)
    return chroma, times


def _extract_midi_notes(midi_path: str | Path) -> List[NoteSegment]:
    """Extract active MIDI notes per time segment.

    Groups consecutive time windows with identical active note sets.
    """
    events, tempo, tpb = _parse_midi_events(midi_path)
    if not events:
        return []

    max_tick = events[-1][0]
    duration = _tick_to_second(max_tick, tempo, tpb)
    hop = 0.05  # 50ms resolution
    n_frames = max(1, int(duration / hop) + 1)

    # Track active notes per frame
    active: set[int] = set()
    event_idx = 0
    frame_notes: list[list[int]] = [[] for _ in range(n_frames)]

    for frame in range(n_frames):
        t = frame * hop
        # Process all events up to current time
        while event_idx < len(events):
            tick, etype, note, velocity = events[event_idx]
            sec = _tick_to_second(tick, tempo, tpb)
            if sec > t:
                break
            if etype == "on":
                active.add(note)
            elif etype == "off" and note in active:
                active.discard(note)
            event_idx += 1
        frame_notes[frame] = sorted(active)

    # Merge consecutive frames with same note set
    segments: list[NoteSegment] = []
    for i, pitches in enumerate(frame_notes):
        t = round(i * hop, 2)
        if segments and segments[-1].pitches == pitches:
            segments[-1].end = t
        else:
            segments.append(NoteSegment(start=t, end=t, pitches=list(pitches)))

    segments = [s for s in segments
                if s.end - s.start >= 0.05 and len(s.pitches) > 0]
    return segments


def analyze_midi(midi_path: str | Path) -> AnalysisResult:
    """Analyze a MIDI file and return chord events + note segments."""
    chroma, times = _midi_to_chroma_timeline(midi_path, hop_length=0.1)
    chords = segment_chords(chroma, times, min_duration=0.3)
    notes = _extract_midi_notes(midi_path)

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

    # Label inversions using note data
    from .chords import label_inversions
    label_inversions(chords, notes)

    duration = float(times[-1]) if len(times) > 0 else 0.0

    return AnalysisResult(
        duration=duration,
        chords=chords,
        notes=notes,
        source_type="midi",
        key=key_info,
    )
