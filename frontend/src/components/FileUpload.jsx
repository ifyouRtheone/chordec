import { useCallback, useState, useRef } from "react";

export default function FileUpload({ onAnalyze, status, error }) {
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef(null);
  const [fileName, setFileName] = useState("");

  const handleFile = useCallback(
    (file) => {
      if (!file) return;
      setFileName(file.name);
      onAnalyze(file);
    },
    [onAnalyze]
  );

  const onDrop = useCallback(
    (e) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      handleFile(file);
    },
    [handleFile]
  );

  const onDragOver = (e) => {
    e.preventDefault();
    setDragOver(true);
  };

  const onDragLeave = () => setDragOver(false);

  const onChange = (e) => {
    const file = e.target.files[0];
    handleFile(file);
  };

  const busy = status === "uploading" || status === "analyzing";

  return (
    <div className="upload-section">
      <div
        className={`dropzone ${dragOver ? "dragover" : ""} ${busy ? "busy" : ""}`}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onClick={() => !busy && inputRef.current?.click()}
      >
        {busy ? (
          <div className="spinner" />
        ) : (
          <span className="dropzone-icon">&#x1F3B5;</span>
        )}
        <p className="dropzone-text">
          {busy
            ? `Analyzing ${fileName}...`
            : "Drop MP3 / WAV / MIDI file here, or click to select"}
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".mp3,.wav,.flac,.ogg,.m4a,.mid,.midi"
          onChange={onChange}
          hidden
        />
        {error && <p className="error-msg">{error}</p>}
      </div>
    </div>
  );
}
