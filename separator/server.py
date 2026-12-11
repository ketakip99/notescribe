"""Vocal separation service using Demucs/Spleeter. Run: uvicorn server:app --port 8000"""
import math
import pathlib
import subprocess
import tempfile
import wave
from array import array
from fastapi import FastAPI, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

app = FastAPI()
spleeter_model = None

@app.get("/health")
async def health():
    return {"ok": True}

def find_vocals(folder: pathlib.Path):
    return next(folder.rglob("vocals.wav"), None)


def run_spleeter(src: pathlib.Path, output: pathlib.Path):
    global spleeter_model
    from spleeter.separator import Separator

    if spleeter_model is None:
        spleeter_model = Separator("spleeter:2stems")
    spleeter_model.separate_to_file(
        str(src), str(output), codec="wav", synchronous=True
    )


def compact_wav(source: pathlib.Path, destination: pathlib.Path):
    target_rate = 16000
    with wave.open(str(source), "rb") as wav:
        channels = wav.getnchannels()
        rate = wav.getframerate()
        width = wav.getsampwidth()
        frames = wav.readframes(wav.getnframes())
    if width != 2:
        raise ValueError("Only 16-bit vocal stems are supported")

    samples = array("h")
    samples.frombytes(frames)
    if samples.itemsize != 2:
        raise ValueError("Unexpected WAV sample width")
    input_frames = len(samples) // channels
    output_frames = max(1, math.ceil(input_frames * target_rate / rate))
    compact = array("h", [0]) * output_frames
    ratio = rate / target_rate
    for index in range(output_frames):
        source_position = min(input_frames - 1, index * ratio)
        left = int(source_position)
        right = min(input_frames - 1, left + 1)
        amount = source_position - left
        total = 0.0
        for channel in range(channels):
            a = samples[left * channels + channel]
            b = samples[right * channels + channel]
            total += a + (b - a) * amount
        compact[index] = max(-32768, min(32767, round(total / channels)))

    with wave.open(str(destination), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(target_rate)
        wav.writeframes(compact.tobytes())


@app.post("/separate")
async def separate(file: UploadFile, engine: str = Form("demucs")):
    work = pathlib.Path(tempfile.mkdtemp())
    src = work / ("in" + (pathlib.Path(file.filename or "").suffix or ".wav"))
    src.write_bytes(await file.read())
    try:
        output = work / "out"
        if engine == "spleeter":
            run_spleeter(src, output)
            result = None
        elif engine == "demucs":
            result = subprocess.run(
                ["demucs", "--two-stems=vocals", "-o", str(output), str(src)],
                capture_output=True,
                text=True,
                check=False,
            )
        else:
            raise HTTPException(status_code=400, detail="Unknown separation engine")
    except ModuleNotFoundError as exc:
        raise HTTPException(status_code=500, detail="Spleeter is not installed in the backend environment") from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=500, detail="Demucs is not installed in the backend environment") from exc

    if result is not None and result.returncode != 0:
        detail = (result.stderr or result.stdout or "Demucs failed").strip()
        raise HTTPException(status_code=500, detail=detail[-2000:])

    vocals = find_vocals(work / "out")
    if vocals is None:
        raise HTTPException(status_code=500, detail="Separation completed without producing vocals.wav")
    compact = work / "vocals-compact.wav"
    try:
        compact_wav(vocals, compact)
    except (OSError, ValueError) as exc:
        raise HTTPException(status_code=500, detail=f"Could not prepare the vocal stem: {exc}") from exc
    return FileResponse(compact, media_type="audio/wav")
