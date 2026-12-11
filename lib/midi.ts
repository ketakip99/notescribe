import type { Note } from './pitch';

const vlq = (n: number): number[] => {
  const b = [n & 0x7f];
  while ((n >>= 7) > 0) b.unshift((n & 0x7f) | 0x80);
  return b;
};

// Standard MIDI file (format 0, concert pitch, 120 bpm unless told otherwise)
export function toMidiFile(notes: Note[], bpm = 120) {
  const tpq = 480, tps = (tpq * bpm) / 60; // ticks per second
  const ev: { t: number; d: number[] }[] = [];
  for (const n of notes) {
    ev.push({ t: Math.round(n.start * tps), d: [0x90, n.midi, 90] });
    ev.push({ t: Math.round((n.start + n.dur) * tps), d: [0x80, n.midi, 0] });
  }
  ev.sort((a, b) => a.t - b.t || a.d[0] - b.d[0]); // note-off before note-on on ties
  const us = Math.round(60000000 / bpm);
  const trk: number[] = [0, 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255];
  let last = 0;
  for (const e of ev) { trk.push(...vlq(e.t - last), ...e.d); last = e.t; }
  trk.push(0, 0xff, 0x2f, 0);
  const len = trk.length;
  return new Uint8Array([
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, tpq >> 8, tpq & 255,
    0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255,
    ...trk,
  ]);
}
