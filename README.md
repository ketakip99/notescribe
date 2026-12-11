# Notescribe

Notescribe helps you turn a song, a hummed melody, or a recording into musical
notes for your instrument. You can upload audio, record from your microphone,
choose an instrument, view the detected notes, play them back, copy them, or
download them as a MIDI file.

Try the live app at <https://notescribe-one.vercel.app>.

## Using Notescribe

1. Open the app and choose **Upload audio**, **Record from mic**, or **Try a
   demo tune**.
2. Choose what you are analysing:
   - **Single melody** for a solo voice or instrument.
   - **Song, quick vocal filter** for a fast browser-based approximation.
   - **Song, AI vocal separation** for the best vocal-isolation result.
3. Select your instrument and optionally choose a starting time.
4. Click **Transcribe words from the audio** if you also want optional lyric
   transcription.
5. Review the notes, play them back, copy them, or download a MIDI file.

The demo tune is the project owner's `iktara.mp3` file when that file is
included in the deployment. Otherwise, the app uses its built-in generated
demo tune.

Microphone access requires HTTPS or localhost. Audio analysis is limited to 60
seconds from the selected starting time.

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
`127.0.0.1:8000`. Set `SEPARATOR_URL` only if you want Next.js to use a
different service URL.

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

## Deploying the app

The live prototype uses two services:

- **Vercel** hosts the Next.js frontend.
- **Render** hosts the Python/FastAPI Demucs backend.

GitHub Pages can host only the static frontend and cannot run the Next.js API
proxy or Python/Demucs service required for AI vocal separation.

For a new deployment, import the repository into Vercel using the repository
root. Then create a Render Web Service with:

- Root directory: `separator`
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn server:app --host 0.0.0.0 --port $PORT`

Finally, add this Vercel production environment variable, replacing the URL:

```text
SEPARATOR_URL=https://YOUR-RENDER-SERVICE.onrender.com/separate
```

The free Render plan can sleep when unused, so the first AI request after a
period of inactivity may take about a minute to start.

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

Only add `public/iktara.mp3` if you own the recording or have permission to
redistribute it. Keep other recordings and secrets out of Git. Model weights
are downloaded when needed and are not stored in the repository.

## MIDI

“Download MIDI” exports a format-0 file at concert pitch and 120 BPM.
