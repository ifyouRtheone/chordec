import { useRef, useEffect, useState, useCallback } from "react";

export default function WaveformPlayer({ audioSrc, midiSrc, duration, onTimeUpdate, onPlayState }) {
  const audioRef = useRef(null);
  const midiRef = useRef(null);
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(duration || 0);

  // Audio playback
  useEffect(() => {
    if (!audioSrc) return;
    const audio = audioRef.current;
    if (!audio) return;

    const onLoaded = () => setAudioDuration(audio.duration || duration);
    const onEnded = () => { setPlaying(false); onPlayState(false); };

    audio.addEventListener("loadedmetadata", onLoaded);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("loadedmetadata", onLoaded);
      audio.removeEventListener("ended", onEnded);
    };
  }, [audioSrc, duration, onPlayState]);

  // Web MIDI playback
  useEffect(() => {
    if (!midiSrc) return;
    let midiAccess = null;
    let outputs = [];

    navigator.requestMIDIAccess?.().then((ma) => {
      midiAccess = ma;
      outputs = Array.from(ma.outputs.values());
    }).catch(() => {});

    return () => {
      midiAccess?.close();
    };
  }, [midiSrc]);

  const playMidiNote = useCallback((note, velocity, output) => {
    if (!output) return;
    output.send([0x90, note, velocity]);
  }, []);

  const stopMidiNote = useCallback((note, output) => {
    if (!output) return;
    output.send([0x80, note, 0]);
  }, []);

  const rAF = useCallback(() => {
    if (!audioRef.current) return;
    const t = audioRef.current.currentTime;
    setTime(t);
    onTimeUpdate(t);
    rafRef.current = requestAnimationFrame(rAF);
  }, [onTimeUpdate]);

  useEffect(() => {
    if (playing) {
      rafRef.current = requestAnimationFrame(rAF);
    } else {
      cancelAnimationFrame(rafRef.current);
    }
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, rAF]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
    } else {
      audio.play();
    }
    setPlaying(!playing);
    onPlayState(!playing);
  };

  const handleSeek = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    const newTime = ratio * (audioDuration || duration);
    if (audioRef.current) {
      audioRef.current.currentTime = newTime;
    }
    setTime(newTime);
    onTimeUpdate(newTime);
  };

  const formatTime = (s) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  const progress = audioDuration > 0 ? (time / audioDuration) * 100 : 0;

  return (
    <div className="player">
      {audioSrc && <audio ref={audioRef} src={audioSrc} crossOrigin="anonymous" />}
      <div className="player-controls">
        <button className="btn-play" onClick={togglePlay}>
          {playing ? "⏸" : "▶"}
        </button>
        <span className="player-time">{formatTime(time)} / {formatTime(audioDuration || duration)}</span>
      </div>
      <div className="player-bar" onClick={handleSeek}>
        <div className="player-bar-progress" style={{ width: `${progress}%` }} />
      </div>
      {midiSrc && !audioSrc && (
        <p className="midi-hint">MIDI file loaded. Press play in your browser MIDI player.</p>
      )}
    </div>
  );
}
