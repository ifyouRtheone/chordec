# Chordec — Product Context

## Users
Musicians, producers, and music learners who want to understand chord progressions in songs. They upload audio or MIDI files and expect clean, immediate, musically-accurate feedback. No onboarding; they already know what chords are.

## Product purpose
Detect chords, individual notes, and musical key from audio/MIDI files. Display them on a timeline synchronized with playback. A piano keyboard shows active notes in real-time. Chords are labeled both absolutely (C, Am7) and functionally (I, vi7) relative to the detected key.

## Brand & tone
- Studio-tool, not consumer fluff. Serious but not clinical.
- Precision matters: chord labels and note names must be instantly readable.
- Music is emotional. The interface should feel warm and focused, not like a spreadsheet.
- Anti-references: music streaming apps (too casual), DAW plugins (too skeuomorphic), spreadsheets (too cold).

## Register
product

## Scene sentence
A guitarist learning a song by ear, sitting at a desk in a dim room around 10pm, a single warm lamp on. The screen is the only bright surface. They're listening closely, checking if the Dm7 they're hearing matches what Chordec says. Mood: curious, focused, slightly tired. The interface should feel like a reliable instrument, not a notification factory.

## Design direction
- Dark, warm-neutral background (not blue-black). Think studio control room at night.
- One strong accent color for chord labels and active piano keys (warm amber/gold).
- Typography: monospace (JetBrains Mono) for chord labels, note names, and MIDI data; sans-serif (Inter) for UI chrome.
- Piano keyboard is the visual anchor — white keys matte warm, black keys with subtle gradient, active keys glow amber.
- Chord timeline with color-coded blocks; each unique chord label gets its own color.
- Current chord displayed large at center with Roman numeral beneath.
- Debug panel for power users: shows raw MIDI notes, chord segments, and time boundaries.
- No glassmorphism. No card hell. No side-stripe borders. No `#000` or `#fff`.
- OKLCH color space throughout — tinted neutrals, restrained accent (~8% of surface).

## Key features
1. **Chord recognition**: 17 chord qualities × 12 roots = 204 templates, HMM Viterbi decoding with Circle of Fifths transition matrix
2. **Multi-pitch detection**: Spotify basic-pitch CNN model (primary) with CQT + iterative harmonic peeling as fallback
3. **Key detection**: Krumhansl-Schmuckler 24-key profile correlation → C major / A minor / etc.
4. **Roman numeral analysis**: Each chord labeled with diatonic function (I, ii, V7) relative to detected key
5. **Piano keyboard**: 5 octaves (C2-B6, 60 keys), real-time highlighting with ±250ms persistence window and asymmetric attack/release transitions
6. **Chord timeline**: Color-coded blocks with playhead and time axis
7. **Debug panel**: Active pitches, MIDI numbers, nearby segments for verification
