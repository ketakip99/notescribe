# Notescribe

Notescribe turns a recording or a song into notes for your instrument. It can
analyse a solo melody, apply a quick vocal filter in the browser, or use the
pretrained Demucs model for AI vocal separation. Notescribe also has optional
on-device lyric transcription with Whisper Tiny English.

## Requirements

- Node.js 20 or newer
- Python 3.10 or newer for AI vocal separation
- `ffmpeg` available on your PATH for Demucs

## Run locally

Install JavaScript dependencies:

```sh
npm install
```

Set up the vocal separation service once:

```sh
python3 -m venv separator/.venv
separator/.venv/bin/python -m pip install -r separator/requirements.txt
```

On Windows, use `py -m venv separator/.venv` and install requirements with
`separator\.venv\Scripts\python.exe -m pip install -r separator\requirements.txt`.

Then start the app and AI service together:

```sh
npm run dev
```

Open <http://localhost:3000>. The first Demucs use may download model weights
and take a while. The “Song, AI vocal separation” option requires the Python
setup above; the other modes run without it. The service starts on
`127.0.0.1:8000`. Set `SEPARATOR_URL` only if you want Next.js to use a different
service URL.

Microphone access requires HTTPS or localhost.

## Deploy the prototype

The recommended prototype deployment is:

- **Frontend:** Vercel, using the repository root as the project root.
- **AI backend:** Render, using the `separator/` directory as a Python web service.

The repository includes [`render.yaml`](./render.yaml) with the Render service
configuration. In Render, create the service from this repository or use the
Blueprint flow. It runs `separator/server.py` with Uvicorn and exposes a health
check at `/health`.

After Render deploys, copy its service URL and add this environment variable in
Vercel:

```text
SEPARATOR_URL=https://YOUR-RENDER-SERVICE.onrender.com/separate
```

The existing Next.js route forwards AI separation requests to that backend.
The other analysis modes run in the browser. GitHub Pages cannot run the
Next.js API route or the Python/Demucs service, so it is not suitable for the
full feature set without additional frontend changes.

## Modes and models

- **Single melody** analyses a solo voice or instrument.
- **Song, quick vocal filter** emphasizes the stereo centre and vocal frequency
  range. It is approximate and runs in the browser.
- **Song, AI vocal separation** sends up to 60 seconds of audio to the local
  Demucs service and analyses its vocal stem.
- **Transcribe words from the audio** downloads `Xenova/whisper-tiny.en` on
  first use and runs it in the browser. Whisper is a speech model, so sung words
  can be inaccurate, especially outside English.

The project uses pretrained models and does not currently include a model
training pipeline. Better results would first require a defined target (for
example, improved sung-lyric recognition), an evaluation set, and comparison of
existing models or signal-processing approaches. Fine-tuning is optional, not
needed to run Notescribe.

## Open source on GitHub

The repository is licensed under MIT. To publish it, create an empty repository
on GitHub, then run these commands from this folder (replace the URL with your
repository URL):

```sh
git init
git add .
git commit -m "Initial open source release"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/notescribe.git
git push -u origin main
```

The bundled `Iktara.mp3` and `KalHoNaHo.mp3` demo tracks are excluded from Git
because they are copyrighted recordings. Add only audio you have permission to
redistribute. Model weights are downloaded when needed and are not stored in
the repository.

## MIDI

“Download MIDI” exports a format-0 file at concert pitch and 120 BPM.
