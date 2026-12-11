"""Vocal separation service using Demucs. Run: uvicorn server:app --port 8000"""
import pathlib, subprocess, tempfile
from fastapi import FastAPI, UploadFile
from fastapi.responses import FileResponse

app = FastAPI()

@app.get("/health")
async def health():
    return {"ok": True}

@app.post("/separate")
async def separate(file: UploadFile):
    work = pathlib.Path(tempfile.mkdtemp())
    src = work / ("in" + (pathlib.Path(file.filename or "").suffix or ".wav"))
    src.write_bytes(await file.read())
    subprocess.run(["demucs", "--two-stems=vocals", "-o", str(work / "out"), str(src)], check=True)
    return FileResponse(next((work / "out").rglob("vocals.wav")), media_type="audio/wav")
