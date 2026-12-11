// Copy a time window of an AudioBuffer (keeps analysis fast and uploads small)
export function sliceBuffer(ab: AudioBuffer, startSec: number, maxSec: number): AudioBuffer {
  const sr = ab.sampleRate;
  const from = Math.min(ab.length, Math.floor(startSec * sr));
  const len = Math.max(1, Math.min(ab.length - from, Math.floor(maxSec * sr)));
  const out = new AudioBuffer({ length: len, sampleRate: sr, numberOfChannels: ab.numberOfChannels });
  for (let c = 0; c < ab.numberOfChannels; c++) out.copyToChannel(ab.getChannelData(c).subarray(from, from + len), c);
  return out;
}

// Quick, approximate vocal emphasis: vocals sit in the stereo centre and in the
// 180 Hz - 3.5 kHz band. Keep the mid signal, drop bass/kick and hiss.
export function quickVocals(ab: AudioBuffer): Promise<AudioBuffer> {
  const n = ab.length, sr = ab.sampleRate;
  const L = ab.getChannelData(0), R = ab.numberOfChannels > 1 ? ab.getChannelData(1) : L;
  const off = new OfflineAudioContext(1, n, sr);
  const mono = off.createBuffer(1, n, sr), m = mono.getChannelData(0);
  for (let i = 0; i < n; i++) m[i] = (L[i] + R[i]) / 2;
  const src = off.createBufferSource();
  src.buffer = mono;
  const hp = off.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180;
  const lp = off.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3500;
  src.connect(hp).connect(lp).connect(off.destination);
  src.start();
  return off.startRendering();
}

// 16-bit mono, 16 kHz WAV so the Vercel function request stays below its
// payload limit while retaining enough detail for vocal separation.
export function encodeWav(ab: AudioBuffer): ArrayBuffer {
  const sampleRate = 16000;
  const n = Math.max(1, Math.ceil(ab.duration * sampleRate));
  const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
  const L = ab.getChannelData(0), R = ab.numberOfChannels > 1 ? ab.getChannelData(1) : L;
  const ratio = ab.sampleRate / sampleRate;
  for (let i = 0; i < n; i++) {
    const source = i * ratio;
    const left = Math.min(L.length - 1, Math.floor(source));
    const right = Math.min(L.length - 1, left + 1);
    const mix = source - left;
    const l = L[left] + (L[right] - L[left]) * mix;
    const r = R[left] + (R[right] - R[left]) * mix;
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, (l + r) / 2)) * 32767, true);
  }
  return buf;
}

// Real source separation (Demucs) via the Next.js route -> Python service
export async function separateOnServer(ab: AudioBuffer, actx: AudioContext, engine: 'demucs' | 'spleeter' = 'demucs'): Promise<AudioBuffer> {
  const fd = new FormData();
  fd.append('file', new Blob([encodeWav(ab)], { type: 'audio/wav' }), 'clip.wav');
  fd.append('engine', engine);
  const res = await fetch('/api/separate', { method: 'POST', body: fd });
  if (!res.ok) {
    const detail = await res.text();
    const looksLikeGatewayError = /<html|<title>502|FUNCTION_PAYLOAD_TOO_LARGE|Bad Gateway/i.test(detail);
    const message = looksLikeGatewayError && engine === 'spleeter'
      ? 'Spleeter timed out on the free backend. Try a shorter clip or use Demucs.'
      : res.status === 503 ? 'AI vocal separation is unavailable. The backend may be waking up; try again in a minute.'
      : res.status === 501 ? 'Vocal separation server is not configured (set SEPARATOR_URL).'
      : detail || 'Vocal separation failed.';
    throw new Error(message);
  }
  return actx.decodeAudioData(await res.arrayBuffer());
}
