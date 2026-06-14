"""FastAPI server for chord analysis."""

import uuid
import shutil
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from analyzer.audio import analyze_audio
from analyzer.midi import analyze_midi
from analyzer.models import AnalysisResult

app = FastAPI(title="Chordec", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Storage directories
UPLOAD_DIR = Path("uploads")
RESULT_DIR = Path("results")
UPLOAD_DIR.mkdir(exist_ok=True)
RESULT_DIR.mkdir(exist_ok=True)

# In-memory result cache (no DB needed for this scale)
results: dict[str, AnalysisResult] = {}
file_registry: dict[str, Path] = {}  # task_id → uploaded file path
file_type_registry: dict[str, str] = {}  # task_id → "midi" | "audio"

AUDIO_EXTENSIONS = {".mp3", ".wav", ".flac", ".ogg", ".m4a", ".aac", ".wma"}
MIDI_EXTENSIONS = {".mid", ".midi", ".smf"}


def _detect_type(filename: str) -> str:
    ext = Path(filename).suffix.lower()
    if ext in MIDI_EXTENSIONS:
        return "midi"
    if ext in AUDIO_EXTENSIONS:
        return "audio"
    raise HTTPException(400, f"Unsupported file type: {ext}")


@app.post("/api/analyze")
async def analyze(file: UploadFile = File(...)):
    """Upload a file and start analysis. Returns task_id immediately."""
    if not file.filename:
        raise HTTPException(400, "No filename provided")

    file_type = _detect_type(file.filename)
    task_id = uuid.uuid4().hex[:12]

    # Save uploaded file
    ext = Path(file.filename).suffix.lower()
    save_path = UPLOAD_DIR / f"{task_id}{ext}"
    with save_path.open("wb") as f:
        shutil.copyfileobj(file.file, f)

    # Run analysis
    try:
        if file_type == "midi":
            result = analyze_midi(str(save_path))
        else:
            result = analyze_audio(str(save_path))

        results[task_id] = result
        file_registry[task_id] = save_path
        file_type_registry[task_id] = file_type

        return {
            "task_id": task_id,
            "status": "done",
            "result": result.to_dict(),
        }
    except Exception as e:
        raise HTTPException(500, f"Analysis failed: {e}")


@app.get("/api/result/{task_id}")
async def get_result(task_id: str):
    """Get analysis result for a completed task."""
    if task_id not in results:
        raise HTTPException(404, "Task not found")
    return {"task_id": task_id, "result": results[task_id].to_dict()}


@app.get("/api/audio/{task_id}")
async def get_audio(task_id: str):
    """Serve the uploaded audio file for frontend playback."""
    if task_id not in file_registry:
        raise HTTPException(404, "File not found")
    path = file_registry[task_id]
    media_type = "audio/mpeg" if path.suffix == ".mp3" else "audio/wav"
    return FileResponse(path, media_type=media_type)


@app.get("/api/midi/{task_id}")
async def get_midi(task_id: str):
    """Serve the MIDI file for frontend Web MIDI playback."""
    if task_id not in file_registry:
        raise HTTPException(404, "File not found")
    if file_type_registry.get(task_id) != "midi":
        raise HTTPException(400, "Not a MIDI file")
    return FileResponse(file_registry[task_id], media_type="audio/midi")


@app.get("/api/health")
async def health():
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8765)
