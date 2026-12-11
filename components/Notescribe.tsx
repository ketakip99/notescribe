'use client';
import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { INSTR, noteName, fingering, PC_COLORS, pc, type Item } from '../lib/instruments';
import { analyzeBuffer, segment, detect, toMidi, decimate, makeDemo, type Note } from '../lib/pitch';
import { sliceBuffer, quickVocals, separateOnServer } from '../lib/separate';
import { transcribe, attachWords } from '../lib/lyrics';
import { toMidiFile } from '../lib/midi';
import Staff from './Staff';

type Sep = 'off' | 'quick' | 'server' | 'spleeter';
const DEMO_START_SECONDS = 25;
const ANALYSIS_WINDOW_SECONDS = 60;
const SEPS: { id: Sep; label: string; hint: string }[] = [
  { id: 'off', label: 'Single melody', hint: 'A solo voice or instrument' },
  { id: 'quick', label: 'Song, quick vocal filter', hint: 'In your browser, approximate' },
  { id: 'server', label: 'Song, AI vocal separation', hint: 'Demucs on your server, best results' },
  { id: 'spleeter', label: 'Song, Spleeter separation', hint: 'Experimental alternative model' },
];

export default function Notescribe() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [inst, setInst] = useState('piano');
  const [status, setStatus] = useState('Drop in a song, hum a tune, or try the demo.');
  const [progress, setProgress] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [sep, setSep] = useState<Sep>('quick');
  const [from, setFrom] = useState(0);
  const [lyrics, setLyrics] = useState(false);
  const [fileName, setFileName] = useState('');
  const [flash, setFlash] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const actxRef = useRef<AudioContext | null>(null);
  const songRef = useRef<AudioBuffer | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const playbackRef = useRef<Set<OscillatorNode>>(new Set());
  const analysisRef = useRef(0);

  function stopPlayback() {
    playbackRef.current.forEach((oscillator) => {
      try { oscillator.stop(); } catch { /* already stopped */ }
    });
    playbackRef.current.clear();
  }

  const actx = () => (actxRef.current ??= new AudioContext());

  async function runDemo() {
    const demoStart = DEMO_START_SECONDS;
    try {
      setStatus('Loading the demo tune…');
      const response = await fetch('/iktara.mp3');
      if (!response.ok) throw new Error('No bundled demo audio');
      const audio = await actx().decodeAudioData(await response.arrayBuffer());
      setFileName('iktara.mp3');
      songRef.current = audio;
      setFrom(demoStart);
      setStatus('Demo tune loaded. Set your options, then click Get notes.');
    } catch {
      const audio = makeDemo(actx());
      setFileName('generated demo');
      songRef.current = audio;
      setFrom(0);
      setStatus('Demo tune loaded. Set your options, then click Get notes.');
    }
  }

  const finish = (n: Note[]) => {
    setNotes(n);
    setStatus(n.length ? `${n.length} notes found.` : 'No clear notes found. Try another start time, or the AI vocal separation.');
  };

  async function run(full: AudioBuffer, mode: Sep, start: number, withLyrics: boolean) {
    const analysisId = analysisRef.current;
    try {
      const win = sliceBuffer(full, start, ANALYSIS_WINDOW_SECONDS); // Never send/analyse more than one minute
      let voice = win;
      if (mode === 'quick') { setStatus('Emphasising the vocal range…'); voice = await quickVocals(win); }
      if (mode === 'server') { setStatus('Separating vocals with Demucs (can take a minute)…'); voice = await separateOnServer(win, actx(), 'demucs'); }
      if (mode === 'spleeter') { setStatus('Separating vocals with Spleeter (up to 60 seconds; can take a minute)…'); voice = await separateOnServer(win, actx(), 'spleeter'); }
      if (analysisId !== analysisRef.current) return;
      setStatus('Listening for notes…');
      let n = await analyzeBuffer(voice, setProgress);
      if (analysisId !== analysisRef.current) return;
      setProgress(null);
      if (withLyrics && n.length) n = attachWords(n, await transcribe(voice, setStatus));
      finish(n);
    } catch (e) {
      setProgress(null);
      setStatus(e instanceof Error ? e.message : 'Something went wrong.');
    }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setStatus('Decoding audio…');
      songRef.current = await actx().decodeAudioData(await file.arrayBuffer());
      setFileName(file.name);
      setStatus('Audio loaded. Set your options, then click Get notes.');
    } catch {
      setStatus('Could not read that audio. Try MP3, WAV, M4A or OGG.');
    }
  }

  async function toggleMic() {
    if (stopRef.current) return stopRef.current();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
      const c = actx();
      const an = c.createAnalyser();
      an.fftSize = 4096;
      c.createMediaStreamSource(stream).connect(an);
      const buf = new Float32Array(an.fftSize), sr = c.sampleRate / 4, dt = 0.04, frames: number[] = [];
      const timer = setInterval(() => {
        an.getFloatTimeDomainData(buf);
        const m = toMidi(detect(decimate(buf), sr));
        frames.push(m);
        setStatus(`Recording… ${m > 0 ? noteName(m) : 'listening'} (${(frames.length * dt).toFixed(0)}s)`);
      }, dt * 1000);
      stopRef.current = () => {
        clearInterval(timer);
        stream.getTracks().forEach((t) => t.stop());
        stopRef.current = null;
        setRecording(false);
        finish(segment(frames, dt));
      };
      setRecording(true);
    } catch {
      setStatus('Microphone unavailable. Allow mic access, or upload a file instead.');
    }
  }

  const I = INSTR[inst];
  const items: Item[] = useMemo(
    () => notes.map((n) => ({ ...n, w: n.midi + I.t, out: n.midi < I.lo || n.midi > I.hi, fing: fingering(n.midi, I) })),
    [notes, I]
  );

  function tone(midi: number, at: number, dur: number) {
    const c = actx(), o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle';
    o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.25, at + 0.02);
    g.gain.setValueAtTime(0.25, at + Math.max(0.03, dur - 0.03));
    g.gain.linearRampToValueAtTime(0, at + dur);
    o.connect(g).connect(c.destination);
    o.start(at);
    o.stop(at + dur + 0.02);
    playbackRef.current.add(o);
    o.addEventListener('ended', () => playbackRef.current.delete(o), { once: true });
  }

  function play() {
    stopPlayback();
    const c = actx();
    c.resume();
    const t0 = c.currentTime + 0.1;
    notes.forEach((n) => tone(n.midi, t0 + n.start, n.dur));
  }

  function playNote(n: Item, i: number) {
    stopPlayback();
    const c = actx();
    c.resume();
    tone(n.midi, c.currentTime + 0.02, Math.min(Math.max(n.dur, 0.3), 1.5));
    setFlash(i);
    setTimeout(() => setFlash((f) => (f === i ? null : f)), 300);
  }

  function getNotes() {
    stopPlayback();
    analysisRef.current += 1;
    if (!songRef.current) {
      setStatus('Choose an audio file or try the demo tune first.');
      return;
    }
    run(songRef.current, sep, from, lyrics);
  }

  async function copy() {
    const txt = `${I.n}: ${items.map((n) => noteName(n.w)).join(' ')}`;
    try { await navigator.clipboard.writeText(txt); setStatus('Copied to clipboard.'); } catch { setStatus(txt); }
  }

  function exportMidi() {
    const url = URL.createObjectURL(new Blob([toMidiFile(notes)], { type: 'audio/midi' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'notescribe.mid';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="mx-auto max-w-4xl px-4 pb-16 pt-9">
      <h1 className="mb-2 text-5xl font-bold leading-none tracking-tight sm:text-6xl">
        Notescribe
        <span className="ml-3 inline-flex gap-1 align-middle">
          {PC_COLORS.slice(0, 7).map((c, i) => (
            <i key={c} style={{ background: c }} className={`size-3.5 rounded-full border-2 border-ink ${i % 2 ? '-translate-y-1.5' : ''}`} />
          ))}
        </span>
      </h1>
      <p className="mb-7 max-w-prose text-lg text-mute">Upload a song or hum a tune. We pick out the singing, find the notes and rewrite them for your instrument.</p>

      <section className="card">
        <div className="mb-5 rounded-xl border-[2.5px] border-ink bg-[#fffdf5] p-3.5 text-sm leading-relaxed">
          <b className="block text-base">How to use</b>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
            <li>Choose an audio file, or click <b>Try a demo tune</b>.</li>
            <li>Set <b>Start at (s)</b> before analysing. For the bundled Iktara demo, the recommended timestamp is <b>25 seconds</b>.</li>
            <li>Choose your options and timestamp, then click <b>Get notes</b> to start analysis. Only 60 seconds from that timestamp are analysed; changing the timestamp does not analyse until you press the button.</li>
          </ol>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button className="btn bg-[#ff8e8e]" onClick={() => fileRef.current?.click()}>Upload audio</button>
          <input ref={fileRef} type="file" accept="audio/*" hidden onChange={onFile} />
          <button className={`btn ${recording ? 'bg-[#ff5c5c] text-white' : 'bg-[#7ee8c7]'}`} onClick={toggleMic}>{recording ? 'Stop recording' : 'Record from mic'}</button>
          <button className="btn bg-[#ffe066]" onClick={runDemo}>Try a demo tune</button>
        </div>

        <fieldset className="mt-5">
          <legend className="mb-2 font-semibold">What are you uploading?</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {SEPS.map((s) => (
              <label key={s.id} className={`cursor-pointer rounded-xl border-[2.5px] border-ink p-3 ${sep === s.id ? 'bg-[#e9e2ff] shadow-[3px_3px_0_var(--color-ink)]' : 'bg-white'}`}>
                <input type="radio" name="sep" className="sr-only" checked={sep === s.id} onChange={() => setSep(s.id)} />
                <b className="block">{s.label}</b>
                <span className="text-sm text-mute">{s.hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          <label className="flex items-center gap-2 font-semibold">Instrument
            <select className="field" value={inst} onChange={(e) => setInst(e.target.value)}>
              {Object.entries(INSTR).map(([k, v]) => <option key={k} value={k}>{v.n}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 font-semibold">Start at (s)
            <input className="field w-24" type="number" min={0} value={from} onChange={(e) => setFrom(Math.max(0, Number(e.target.value) || 0))} />
          </label>
          <label className="flex items-center gap-2 font-semibold">
            <input type="checkbox" className="size-5 accent-violet-600" checked={lyrics} onChange={(e) => setLyrics(e.target.checked)} />
            Transcribe words from the audio
          </label>
          <button className="btn bg-[#c9e8ff]" onClick={getNotes}>Get notes</button>
        </div>

        {progress != null && (
          <div className="mt-4 h-2.5 overflow-hidden rounded-md border-2 border-ink bg-white">
            <i className="block h-full bg-violet-500" style={{ width: `${progress * 100}%` }} />
          </div>
        )}
        <p className="mt-4 min-h-6 text-mute" role="status" aria-live="polite">{status}</p>
      </section>

      {items.length > 0 && (
        <section className="card">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold">Notes for {I.n}</h2>
            <div className="flex flex-wrap gap-2">
              <button className="btn" onClick={play}>Play back</button>
              <button className="btn" onClick={copy}>Copy notes</button>
              <button className="btn bg-[#c9e8ff]" onClick={exportMidi}>Download MIDI</button>
            </div>
          </div>
          <div className="overflow-x-auto rounded-xl border-[2.5px] border-ink bg-[#fffdf5]"><Staff items={items} onPlay={playNote} /></div>
          <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(124px,1fr))] gap-2.5">
            {items.map((n, i) => (
              <button type="button" key={i} onClick={() => playNote(n, i)} aria-label={`Play ${noteName(n.w)}`}
                className={`cursor-pointer rounded-xl border-[2.5px] border-ink px-2.5 py-2 text-left transition hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-violet-500 ${flash === i ? 'ring-4 ring-violet-400' : ''}`}
                style={{ background: n.out ? '#fff0e6' : `color-mix(in srgb, ${PC_COLORS[pc(n.w)]} 28%, #fff)`, boxShadow: `3px 3px 0 ${n.out ? '#e8590c' : PC_COLORS[pc(n.w)]}` }}>
                <b className="block text-[22px] leading-tight">{noteName(n.w)}</b>
                {n.word && <span className="block text-sm font-semibold">{n.word}</span>}
                <span className="block text-xs text-mute">{n.dur.toFixed(2)}s at {n.start.toFixed(1)}s</span>
                {n.fing && <span className="block text-xs text-mute">{n.fing}</span>}
                {n.out && <em className="text-xs font-bold not-italic text-orange-700">out of range</em>}
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
