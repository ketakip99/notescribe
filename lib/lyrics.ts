import type { Note } from './pitch';

export interface Word { text: string; start: number; end: number }

async function to16k(ab: AudioBuffer): Promise<Float32Array> {
  const off = new OfflineAudioContext(1, Math.ceil(ab.duration * 16000), 16000);
  const src = off.createBufferSource();
  src.buffer = ab;
  src.connect(off.destination);
  src.start();
  return (await off.startRendering()).getChannelData(0);
}

// On-device speech recognition (Whisper via transformers.js). Sung vocals are
// harder than speech, so expect mistakes.
export async function transcribe(ab: AudioBuffer, onStatus: (s: string) => void): Promise<Word[]> {
  onStatus('Loading speech model (first time only)…');
  const { pipeline } = await import('@huggingface/transformers');
  const asr = (await (pipeline as any)('automatic-speech-recognition', 'Xenova/whisper-tiny.en')) as any;
  onStatus('Transcribing the vocal…');
  const out = await asr(await to16k(ab), { return_timestamps: 'word' });
  return ((out.chunks ?? []) as any[]).map((c) => ({
    text: String(c.text).trim(),
    start: c.timestamp[0] ?? 0,
    end: c.timestamp[1] ?? c.timestamp[0] ?? 0,
  }));
}

// Put each word under the first note that sounds while it is sung
export function attachWords(notes: Note[], words: Word[]): Note[] {
  let prev = '';
  return notes.map((n) => {
    const mid = n.start + n.dur / 2;
    const w = words.find((x) => mid >= x.start - 0.05 && mid <= x.end + 0.05)?.text ?? '';
    const word = w && w !== prev ? w : w ? '–' : '';
    prev = w;
    return { ...n, word };
  });
}
