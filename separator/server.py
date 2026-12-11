"""Vocal separation service using Demucs. Run: uvicorn server:app --port 8000"""
import pathlib, subprocess, tempfile
from fastapi import FastAPI, HTTPException, UploadFile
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
    try:
        result = subprocess.run(
            ["demucs", "--two-stems=vocals", "-o", str(work / "out"), str(src)],
            capture_output=True,
            text=True,
            check=False,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=500, detail="Demucs is not installed in the backend environment") from exc

    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "Demucs failed").strip()
        raise HTTPException(status_code=500, detail=detail[-2000:])

    vocals = next((work / "out").rglob("vocals.wav"), None)
    if vocals is None:
        raise HTTPException(status_code=500, detail="Demucs completed without producing vocals.wav")
    return FileResponse(vocals, media_type="audio/wav")
