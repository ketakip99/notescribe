"""Vocal separation service using Demucs. Run: uvicorn server:app --port 8000"""
import pathlib, subprocess, tempfile
from fastapi import FastAPI, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

app = FastAPI()

@app.get("/health")
async def health():
    return {"ok": True}

def find_vocals(folder: pathlib.Path):
    return next(folder.rglob("vocals.wav"), None)


def run_spleeter(src: pathlib.Path, output: pathlib.Path):
    from spleeter.separator import Separator

    Separator("spleeter:2stems").separate_to_file(
        str(src), str(output), codec="wav", synchronous=True
    )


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
    return FileResponse(vocals, media_type="audio/wav")
