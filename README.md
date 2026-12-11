# Notescribe

Notescribe helps you turn a song, a hummed melody, or a recording into musical
notes for your instrument. You can upload audio, record from your microphone,
choose an instrument, view the detected notes, play them back, copy them, or
download them as a MIDI file.

Try the live app at <https://notescribe-one.vercel.app>.
The bundled Iktara demo starts at the recommended timestamp of 25 seconds.

## Using Notescribe

1. Open the app and choose **Upload audio**, **Record from mic**, or **Try a
   demo tune**.
2. Choose what you are analysing:
   - **Single melody** for a solo voice or instrument.
   - **Song, quick vocal filter** for a fast browser-based approximation.
   - **Song, AI vocal separation** for the best vocal-isolation result.
   - **Song, Spleeter separation** to compare an experimental alternative model.
3. Set **Start at (s)** before analysing. The bundled Iktara demo starts at 25
   seconds by default.
4. Select your instrument and optionally choose a different starting time.
5. Click **Transcribe words from the audio** if you also want optional lyric
   transcription.
6. Review the notes, play them back, copy them, or download a MIDI file.

After choosing the audio, options, and timestamp, click **Get notes** to start
analysis. Changing the timestamp or options does not start analysis by itself.

The demo tune is the project owner's `iktara.mp3` file when that file is
included in the deployment. Otherwise, the app uses its built-in generated
demo tune.

Microphone access requires HTTPS or localhost. Every analysis mode is limited to
the first 60 seconds from the selected starting time, even when the uploaded
file is several minutes long.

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

## Modes and models

- **Single melody** analyses a solo voice or instrument.
- **Song, quick vocal filter** emphasizes the stereo centre and vocal frequency
  range. It is approximate and runs in the browser.
- **Song, AI vocal separation** sends up to 60 seconds of audio to the local
  Demucs service and analyses its vocal stem.
- **Song, Spleeter separation** sends up to 60 seconds of audio to the same
  backend using Spleeter's two-stem model for comparison.
- **Transcribe words from the audio** downloads `Xenova/whisper-tiny.en` on
  first use and runs it in the browser. Whisper is a speech model, so sung words
  can be inaccurate, especially outside English.

The project uses pretrained models. Better results would first require a defined target (for
example, improved sung-lyric recognition), an evaluation set, and comparison of
existing models or signal-processing approaches which are in currently under development. Fine-tuning is optional, not
needed to run Notescribe. 

`public/iktara.mp3` is the owner-provided demo recording included with this
prototype.

Spleeter is an experimental comparison model. It may sound better or worse
than Demucs depending on the recording. The backend uses Python 3.11 because
Spleeter's TensorFlow dependencies are not compatible with Render's default
Python 3.14.

## MIDI

“Download MIDI” exports a format-0 file at concert pitch and 120 BPM.
