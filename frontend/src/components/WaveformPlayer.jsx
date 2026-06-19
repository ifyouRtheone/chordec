import { useRef, useEffect, useState } from "react";

export default function WaveformPlayer({ audioSrc, midiSrc, duration, onTimeUpdate, onPlayState, seekTo, onSeekDone }) {
  const audioRef = useRef(null);
  const rafRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);

  // Use backend duration as the sole source of truth. Browsers can
  // overreport (VBR MP3), underreport, or return Infinity for
  // audio.duration. Librosa's frame-accurate duration is always right.
  const totalDuration = duration || 0;

  // ── Audio element lifecycle ──────────────────────────────────
  useEffect(() => {
    if (!audioSrc) return;
    const audio = audioRef.current;
    if (!audio) return;

    let ended = false;

    const onTimeUpdate = () => {
      if (ended) return;
      const t = audio.currentTime;
      setTime(t);
    };

    const onEnded = () => {
      ended = true;
      setPlaying(false);
      onPlayState(false);
      setTime(totalDuration);
      cancelAnimationFrame(rafRef.current);
    };

    const onPlay = () => {
      setPlaying(true);
      onPlayState(true);
    };

    const onPause = () => {
      // Only set playing=false if it wasn't an ended event
      if (ended) return;
      if (!audio.ended) {
        setPlaying(false);
        onPlayState(false);
      }
    };

    // If the audio was already loaded (browser cache) before the
    // listeners attached, capture the initial time.
    if (audio.currentTime > 0 && !ended) {
      setTime(audio.currentTime);
    }

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);

    return () => {
      ended = true;
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      cancelAnimationFrame(rafRef.current);
    };
  }, [audioSrc, totalDuration, onPlayState]);

  // ── rAF loop for the piano keyboard (needs 60 fps smoothness)
  //    "onTimeUpdate" updates the parent's currentTime which drives
  //    PianoKeyboard, ChordTimeline, CurrentChord, DebugPanel.
  //    The progress bar uses the `time` state set by the timeupdate
  //    event above, which is more reliable for the bar itself.
  useEffect(() => {
    if (!playing) {
      cancelAnimationFrame(rafRef.current);
      return;
    }

    const tick = () => {
      const audio = audioRef.current;
      if (!audio || audio.paused) {
        cancelAnimationFrame(rafRef.current);
        return;
      }
      onTimeUpdate(audio.currentTime);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, onTimeUpdate]);

  // ── External seek (from chord panel / timeline click) ──────
  useEffect(() => {
    if (seekTo == null) return;
    const audio = audioRef.current;
    if (audio) {
      audio.currentTime = seekTo;
      setTime(seekTo);
    }
    onSeekDone?.();
  }, [seekTo, onSeekDone]);

  // ── Toggle play/pause ───────────────────────────────────────
  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  // ── Seek ────────────────────────────────────────────────────
  const handleSeek = (e) => {
    if (!totalDuration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    const newTime = ratio * totalDuration;
    const audio = audioRef.current;
    if (audio) {
      audio.currentTime = newTime;
    }
    setTime(newTime);
    onTimeUpdate(newTime);
  };

  // ── Format helpers ──────────────────────────────────────────
  const fmt = (s) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  const progress = totalDuration > 0 ? (time / totalDuration) * 100 : 0;

  return (
    <div className="player">
      {/* Always render the audio element when src exists so the ref
          is attached before any effect tries to use it. */}
      {audioSrc && <audio ref={audioRef} src={audioSrc} crossOrigin="anonymous" preload="auto" />}

      <div className="player-controls">
        <button
          className={`btn-play ${playing ? "playing" : ""}`}
          onClick={togglePlay}
          aria-label={playing ? "Pause" : "Play"}
        >
          <span className="play-icon" aria-hidden="true" />
        </button>
        <span className="player-time">
          {fmt(time)} / {fmt(totalDuration)}
        </span>
      </div>

      <div className="player-bar" onClick={handleSeek}>
        <div
          className="player-bar-progress"
          style={{ width: `${Math.min(progress, 100)}%` }}
        />
      </div>

      {midiSrc && !audioSrc && (
        <p className="midi-hint">MIDI file loaded. Press play in your browser MIDI player.</p>
      )}
    </div>
  );
}
