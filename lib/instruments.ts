import type { Note } from './pitch';

export const NAMES = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
export const PCSTEP = [0,0,1,1,2,3,3,4,4,5,5,6];
export const SHARP = [0,1,0,1,0,0,1,0,1,0,1,0];
export const PC_COLORS = ['#ff6b6b','#ff8e5e','#ffb347','#ffd23f','#c6e04a','#6fdc6f','#3ddbb0','#4cc9f0','#5a9bff','#7b5cff','#b05cff','#ff5cb8'];

// t: semitones added to concert pitch to get written pitch
// lo/hi: sounding range (MIDI). s: open-string MIDI notes, sn: string names, mf: max fret
export interface Instrument { n: string; t: number; lo: number; hi: number; s?: number[]; sn?: string[]; mf?: number }

export const INSTR: Record<string, Instrument> = {
  piano:    { n: 'Piano', t: 0, lo: 21, hi: 108 },
  flute:    { n: 'Flute', t: 0, lo: 60, hi: 96 },
  violin:   { n: 'Violin', t: 0, lo: 55, hi: 100, s: [55,62,69,76], sn: ['G','D','A','E'], mf: 12 },
  guitar:   { n: 'Guitar', t: 12, lo: 40, hi: 88, s: [40,45,50,55,59,64], sn: ['E','A','D','G','B','e'], mf: 15 },
  ukulele:  { n: 'Ukulele', t: 0, lo: 60, hi: 81, s: [67,60,64,69], sn: ['G','C','E','A'], mf: 12 },
  bass:     { n: 'Bass guitar', t: 12, lo: 28, hi: 67, s: [28,33,38,43], sn: ['E','A','D','G'], mf: 15 },
  trumpet:  { n: 'Trumpet (B♭)', t: 2, lo: 55, hi: 82 },
  clarinet: { n: 'Clarinet (B♭)', t: 2, lo: 50, hi: 94 },
  alto:     { n: 'Alto sax (E♭)', t: 9, lo: 49, hi: 80 },
  tenor:    { n: 'Tenor sax (B♭)', t: 14, lo: 44, hi: 75 },
  horn:     { n: 'French horn (F)', t: 7, lo: 34, hi: 77 },
};

export const pc = (m: number) => ((m % 12) + 12) % 12;
export const noteName = (m: number) => NAMES[pc(m)] + (Math.floor(m / 12) - 1);

// Lowest-fret string/fret for a sounding MIDI note
export function fingering(m: number, I: Instrument): string {
  if (!I.s || !I.sn || I.mf === undefined) return '';
  let bi = -1, bf = Infinity;
  for (let i = 0; i < I.s.length; i++) {
    const f = m - I.s[i];
    if (f >= 0 && f <= I.mf && f < bf) { bi = i; bf = f; }
  }
  if (bi < 0) return '';
  return bf === 0 ? `${I.sn[bi]} string open` : `${I.sn[bi]} string, fret ${bf}`;
}

// A note as shown for one instrument (w = written pitch)
export interface Item extends Note { w: number; out: boolean; fing: string }
