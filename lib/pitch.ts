// YIN-style fundamental frequency detector. x: Float32Array of samples, sr: sample rate.
export interface Note { midi: number; start: number; dur: number; word?: string }

export function detect(x: Float32Array, sr: number): number {
  const maxLag = Math.floor(sr / 65);
  const minLag = Math.floor(sr / 1000);
  const W = x.length - maxLag;
  if (W < 64) return -1;

  let e = 0;
  for (let i = 0; i < W; i++) e += x[i] * x[i];
  if (Math.sqrt(e / W) < 0.012) return -1; // too quiet: treat as silence

  // cumulative mean normalised difference function
  const c = new Float32Array(maxLag + 1);
  let run = 0;
  c[0] = 1;
  for (let t = 1; t <= maxLag; t++) {
    let s = 0;
    for (let i = 0; i < W; i++) { const v = x[i] - x[i + t]; s += v * v; }
    run += s;
    c[t] = run ? (s * t) / run : 1;
  }
  for (let t = Math.max(2, minLag); t < maxLag; t++) {
    if (c[t] < 0.18) {
      while (t + 1 < maxLag && c[t + 1] < c[t]) t++;
      const a = c[t - 1], b = c[t], g = c[t + 1], den = a - 2 * b + g;
      return sr / (den ? t + (a - g) / (2 * den) : t); // parabolic refinement
    }
  }
  return -1;
}

export const toMidi = (f: number) => (f > 0 ? Math.round(69 + 12 * Math.log2(f / 440)) : -1);

// Average groups of 4 samples: cheap low-pass + 4x faster analysis
export function decimate(data: Float32Array, dec = 4): Float32Array {
  const out = new Float32Array(Math.floor(data.length / dec));
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (let k = 0; k < dec; k++) s += data[i * dec + k];
    out[i] = s / dec;
  }
  return out;
}

// Per-frame MIDI numbers -> [{ midi, start, dur }]
export function segment(frames: number[], dt: number): Note[] {
  const smooth = frames.map((_, i) => {
    const w = frames.slice(Math.max(0, i - 2), i + 3).sort((a, b) => a - b);
    return w[2]; // median filter removes single-frame glitches
  });
  const notes: Note[] = [];
  for (let i = 0; i < smooth.length; ) {
    let j = i;
    while (j < smooth.length && smooth[j] === smooth[i]) j++;
    if (smooth[i] > 0 && (j - i) * dt >= 0.09) {
      const last = notes[notes.length - 1];
      if (last && last.midi === smooth[i] && i * dt - (last.start + last.dur) < 0.08) {
        last.dur = j * dt - last.start;
      } else notes.push({ midi: smooth[i], start: i * dt, dur: (j - i) * dt });
    }
    i = j;
  }
  return notes.slice(0, 200);
}

// Analyse a decoded AudioBuffer (first 60s), yielding to the UI between chunks
export async function analyzeBuffer(ab: AudioBuffer, onProgress?: (p: number) => void): Promise<Note[]> {
  const dec = 4, FR = 1024, HOP = 256;
  const ch = ab.getChannelData(0);
  const lim = Math.min(ch.length, ab.sampleRate * 60);
  const d = decimate(ch.subarray(0, lim), dec);
  const sr = ab.sampleRate / dec;
  const total = Math.floor((d.length - FR) / HOP);
  const frames: number[] = [];
  for (let f = 0; f < total; ) {
    const end = Math.min(total, f + 120);
    for (; f < end; f++) frames.push(toMidi(detect(d.subarray(f * HOP, f * HOP + FR), sr)));
    onProgress?.(f / total);
    await new Promise((r) => setTimeout(r));
  }
  return segment(frames, HOP / sr);
}

// Synthesised "Twinkle Twinkle" so the app can be tried without a file
export function makeDemo(actx: BaseAudioContext): AudioBuffer {
  const sr = 44100;
  const mel = [[60,.4],[60,.4],[67,.4],[67,.4],[69,.4],[69,.4],[67,.8],[65,.4],[65,.4],[64,.4],[64,.4],[62,.4],[62,.4],[60,.8]];
  const len = mel.reduce((a, b) => a + b[1], 0);
  const ab = actx.createBuffer(1, Math.ceil((len + 0.2) * sr), sr);
  const ch = ab.getChannelData(0);
  let t = 0.1;
  for (const [m, d] of mel) {
    const f = 440 * Math.pow(2, (m - 69) / 12);
    for (let i = 0; i < d * sr; i++) {
      const env = Math.min(1, i / 800, (d * sr - i) / 800);
      ch[Math.floor(t * sr) + i] = 0.4 * env * (Math.sin((2 * Math.PI * f * i) / sr) + 0.3 * Math.sin((4 * Math.PI * f * i) / sr));
    }
    t += d;
  }
  return ab;
}
