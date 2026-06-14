import { useState, useCallback, useEffect } from "react";
import { useAnalysis } from "./hooks/useAnalysis";
import { audioUrl, midiUrl } from "./api";
import FileUpload from "./components/FileUpload";
import WaveformPlayer from "./components/WaveformPlayer";
import CurrentChord from "./components/CurrentChord";
import ChordTimeline from "./components/ChordTimeline";
import PianoKeyboard from "./components/PianoKeyboard";
import DebugPanel from "./components/DebugPanel";
import ThemePicker, { getInitialTheme, applyTheme } from "./components/ThemePicker";
import "./App.css";

export default function App() {
  const { status, result, taskId, fileType, error, analyze, reset } = useAnalysis();
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [fileName, setFileName] = useState("");
  const [theme, setTheme] = useState(getInitialTheme);
  const [seekTo, setSeekTo] = useState(null);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const handleFile = useCallback(
    (file) => {
      setFileName(file.name);
      analyze(file);
    },
    [analyze]
  );

  const handleReset = () => {
    setCurrentTime(0);
    setIsPlaying(false);
    setFileName("");
    setSeekTo(null);
    reset();
  };

  // Seek: update the display AND trigger an audio-element seek.
  const handleSeek = (time) => {
    setCurrentTime(time);
    setSeekTo(time);
  };

  const audioSrc =
    status === "done" && fileType === "audio"
      ? audioUrl(taskId)
      : null;
  const midiSrc =
    status === "done" && fileType === "midi"
      ? midiUrl(taskId)
      : null;

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-title">Chordec</h1>
        <span className="app-subtitle">chord recognition</span>
        <div className="header-right">
          {status === "done" && result?.key && (
            <span className="app-key">
              {result.key.root_name} {result.key.mode}
            </span>
          )}
          {status === "done" && (
            <button className="btn-reset" onClick={handleReset}>
              New
            </button>
          )}
          <ThemePicker theme={theme} onChange={setTheme} />
        </div>
      </header>

      <main className="app-main">
        {/* Idle / uploading state */}
        {(status === "idle" || status === "uploading" || status === "analyzing") && (
          <FileUpload onAnalyze={handleFile} status={status} error={error} />
        )}

        {/* Error state */}
        {status === "error" && (
          <div className="error-state">
            <p className="error-msg">{error}</p>
            <button className="btn-retry" onClick={handleReset}>Try again</button>
          </div>
        )}

        {/* Results */}
        {status === "done" && result && (
          <div className="result-view">
            {/* Piano keyboard */}
            <PianoKeyboard
              notes={result.notes}
              currentTime={currentTime}
            />

            {/* Player bar */}
            <section className="player-section">
              <WaveformPlayer
                audioSrc={audioSrc}
                midiSrc={midiSrc}
                duration={result.duration}
                onTimeUpdate={setCurrentTime}
                onPlayState={setIsPlaying}
                seekTo={seekTo}
                onSeekDone={() => setSeekTo(null)}
              />
            </section>

            {/* Current chord */}
            <section className="chord-display">
              <CurrentChord
                chords={result.chords}
                currentTime={currentTime}
                isPlaying={isPlaying}
              />
            </section>

            {/* Chord analysis panel */}
            <DebugPanel
              notes={result.notes}
              chords={result.chords}
              currentTime={currentTime}
              duration={result.duration}
              onSeek={handleSeek}
            />

            {/* Chord timeline */}
            <section className="timeline-section">
              <ChordTimeline
                chords={result.chords}
                duration={result.duration}
                currentTime={currentTime}
                onSeek={handleSeek}
              />
            </section>
          </div>
        )}
      </main>

      <footer className="app-footer">
        drop mp3, wav, or midi to detect chords
      </footer>
    </div>
  );
}
