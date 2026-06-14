"""Key detection (Krumhansl-Schmuckler) and Roman numeral chord labeling."""

from typing import List, TYPE_CHECKING
import numpy as np

if TYPE_CHECKING:
    from .chords import ChordEvent

PC_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]

# Krumhansl-Schmuckler key profiles, derived from listening experiments.
# Each value represents the perceived "fit" of pitch class i in the key.
KEY_PROFILE_MAJOR = np.array([
    6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88
], dtype=np.float32)

KEY_PROFILE_MINOR = np.array([
    6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17
], dtype=np.float32)


def _chord_pc_vector(root_pc: int, quality: str) -> np.ndarray:
    """Return a 12-dim binary pitch-class vector for the chord's notes."""
    from .chords import CHORD_TEMPLATES
    intervals = CHORD_TEMPLATES.get(quality, (0,))
    vec = np.zeros(12, dtype=np.float32)
    for iv in intervals:
        vec[(root_pc + iv) % 12] = 1.0
    return vec


def detect_key(chords: List["ChordEvent"]) -> tuple[int, str, float]:
    """Detect the song's key from a list of chord events.

    Returns (root_pc, mode, confidence) where mode is "major" or "minor".
    Confidence is the Pearson correlation in [-1, 1] of the winning profile.
    """
    if not chords:
        return 0, "major", 0.0

    # Sum chord pitch-class vectors weighted by chord duration
    profile = np.zeros(12, dtype=np.float32)
    for c in chords:
        if c.root_pc < 0:
            continue
        weight = max(0.0, c.end - c.start)
        profile += _chord_pc_vector(c.root_pc, c.quality) * weight

    if profile.sum() < 1e-6:
        return 0, "major", 0.0

    # Try all 24 candidate keys (12 major + 12 minor), correlate
    best = (0, "major", -2.0)
    profile_centered = profile - profile.mean()
    profile_norm = np.linalg.norm(profile_centered)
    if profile_norm < 1e-6:
        return 0, "major", 0.0

    for mode_name, profile_template in [("major", KEY_PROFILE_MAJOR),
                                         ("minor", KEY_PROFILE_MINOR)]:
        for root in range(12):
            tpl = np.roll(profile_template, root)
            tpl_centered = tpl - tpl.mean()
            tpl_norm = np.linalg.norm(tpl_centered)
            if tpl_norm < 1e-6:
                continue
            corr = float(np.dot(profile_centered, tpl_centered) / (profile_norm * tpl_norm))
            if corr > best[2]:
                best = (root, mode_name, corr)

    return best


# Roman numeral degree mapping for major key (degree → Roman base)
# Capitalization will be adjusted based on chord quality.
_MAJOR_DEGREE_ROMAN = {
    0: "I", 1: "bII", 2: "II", 3: "bIII", 4: "III", 5: "IV",
    6: "#IV", 7: "V", 8: "bVI", 9: "VI", 10: "bVII", 11: "VII",
}
_MINOR_DEGREE_ROMAN = {
    0: "I", 1: "bII", 2: "II", 3: "III", 4: "#III", 5: "IV",
    6: "#IV", 7: "V", 8: "VI", 9: "#VI", 10: "VII", 11: "#VII",
}


def chord_to_roman(root_pc: int, quality: str,
                   key_root_pc: int, key_mode: str) -> str:
    """Convert an absolute chord (root_pc, quality) to a Roman numeral
    relative to the given key.

    Examples:
        chord_to_roman(0, "maj", 0, "major") → "I"
        chord_to_roman(7, "maj", 0, "major") → "V"
        chord_to_roman(7, "7", 0, "major")   → "V7"
        chord_to_roman(2, "min7", 0, "major") → "ii7"
        chord_to_roman(9, "min", 0, "major") → "vi"
        chord_to_roman(10, "maj", 2, "minor") → "VII"
    """
    if root_pc < 0:
        return ""

    degree = (root_pc - key_root_pc) % 12
    if key_mode == "minor":
        roman_base = _MINOR_DEGREE_ROMAN.get(degree, str(degree))
    else:
        roman_base = _MAJOR_DEGREE_ROMAN.get(degree, str(degree))

    # Quality determines case + suffix
    is_minor_chord = quality in ("min", "min7", "minmaj7", "m7b5", "minadd9", "min6")
    is_dim = quality in ("dim", "dim7", "m7b5")

    # Strip accidental prefix temporarily to manipulate case
    accidental = ""
    base = roman_base
    if base.startswith(("b", "#")):
        accidental = base[0]
        base = base[1:]

    # Convert to lowercase if minor or diminished
    if is_minor_chord or is_dim:
        base = base.lower()

    # Build the suffix
    suffix_map = {
        "maj": "", "min": "",
        "7": "7", "maj7": "maj7", "min7": "7",
        "dim": "°", "dim7": "°7", "m7b5": "ø7",
        "minmaj7": "(maj7)",
        "aug": "+", "aug7": "+7", "augmaj7": "+maj7",
        "sus2": "sus2", "sus4": "sus4", "7sus4": "7sus4",
        "6": "6", "min6": "6",
        "add9": "add9", "minadd9": "add9",
        "5": "5",
    }
    suffix = suffix_map.get(quality, quality)

    return f"{accidental}{base}{suffix}"


def key_label(root_pc: int, mode: str) -> str:
    """Human-readable key label, e.g. 'C major' or 'A minor'."""
    if root_pc < 0:
        return ""
    return f"{PC_NAMES[root_pc]} {mode}"
