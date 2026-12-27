// Core music theory: spelled notes, intervals, and chord qualities.

export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';

/** A spelled note: letter plus accidental (-2 = double flat … +2 = double sharp). */
export interface Note {
  letter: Letter;
  acc: number;
}

const LETTERS: Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];

export const mod = (n: number, m: number) => ((n % m) + m) % m;

export function pitchClass(n: Note): number {
  return mod(LETTER_PC[LETTERS.indexOf(n.letter)] + n.acc, 12);
}

const ACC_SYMBOL: Record<number, string> = { [-2]: '𝄫', [-1]: '♭', 0: '', 1: '♯', 2: '𝄪' };

export function noteName(n: Note): string {
  return n.letter + ACC_SYMBOL[n.acc];
}

/** Transpose a note up by a generic interval number (1 = unison, 3 = third…) spanning `semitones`. */
export function transpose(root: Note, number: number, semitones: number): Note {
  const rootIdx = LETTERS.indexOf(root.letter);
  const targetIdx = mod(rootIdx + number - 1, 7);
  const naturalDistance = mod(LETTER_PC[targetIdx] - pitchClass(root), 12);
  let acc = mod(semitones, 12) - naturalDistance;
  if (acc > 6) acc -= 12;
  if (acc < -6) acc += 12;
  return { letter: LETTERS[targetIdx], acc };
}

// ---------- Intervals ----------

export interface Interval {
  id: string;
  name: string;
  short: string;
  semitones: number;
  /** Generic interval number used for spelling (3 for a third, etc.). */
  number: number;
}

export const INTERVALS: Interval[] = [
  { id: 'm2', name: 'Minor 2nd', short: 'm2', semitones: 1, number: 2 },
  { id: 'M2', name: 'Major 2nd', short: 'M2', semitones: 2, number: 2 },
  { id: 'm3', name: 'Minor 3rd', short: 'm3', semitones: 3, number: 3 },
  { id: 'M3', name: 'Major 3rd', short: 'M3', semitones: 4, number: 3 },
  { id: 'P4', name: 'Perfect 4th', short: 'P4', semitones: 5, number: 4 },
  { id: 'TT', name: 'Tritone', short: 'TT', semitones: 6, number: 4 },
  { id: 'P5', name: 'Perfect 5th', short: 'P5', semitones: 7, number: 5 },
  { id: 'm6', name: 'Minor 6th', short: 'm6', semitones: 8, number: 6 },
  { id: 'M6', name: 'Major 6th', short: 'M6', semitones: 9, number: 6 },
  { id: 'm7', name: 'Minor 7th', short: 'm7', semitones: 10, number: 7 },
  { id: 'M7', name: 'Major 7th', short: 'M7', semitones: 11, number: 7 },
  { id: 'P8', name: 'Octave', short: 'P8', semitones: 12, number: 8 },
];

// ---------- Chords ----------

export interface ChordTone {
  /** Degree label relative to the root, e.g. "♭3". */
  label: string;
  number: number;
  semitones: number;
}

export interface ChordQuality {
  id: string;
  name: string;
  /** Suffix used after the root, e.g. "m7♭5" → "Bm7♭5". */
  symbol: string;
  tones: ChordTone[];
}

const T = (label: string, number: number, semitones: number): ChordTone => ({ label, number, semitones });
const R = T('1', 1, 0);
const b3 = T('♭3', 3, 3);
const M3 = T('3', 3, 4);
const P5 = T('5', 5, 7);
const b5 = T('♭5', 5, 6);
const s5 = T('♯5', 5, 8);
const M2 = T('2', 2, 2);
const P4 = T('4', 4, 5);
const b7 = T('♭7', 7, 10);
const M7 = T('7', 7, 11);
const bb7 = T('𝄫7', 7, 9);

export const TRIADS: ChordQuality[] = [
  { id: 'maj', name: 'Major', symbol: '', tones: [R, M3, P5] },
  { id: 'min', name: 'Minor', symbol: 'm', tones: [R, b3, P5] },
  { id: 'dim', name: 'Diminished', symbol: '°', tones: [R, b3, b5] },
  { id: 'aug', name: 'Augmented', symbol: '+', tones: [R, M3, s5] },
  { id: 'sus2', name: 'Suspended 2nd', symbol: 'sus2', tones: [R, M2, P5] },
  { id: 'sus4', name: 'Suspended 4th', symbol: 'sus4', tones: [R, P4, P5] },
];

export const SEVENTHS: ChordQuality[] = [
  { id: 'maj7', name: 'Major 7th', symbol: 'maj7', tones: [R, M3, P5, M7] },
  { id: '7', name: 'Dominant 7th', symbol: '7', tones: [R, M3, P5, b7] },
  { id: 'm7', name: 'Minor 7th', symbol: 'm7', tones: [R, b3, P5, b7] },
  { id: 'm7b5', name: 'Half-diminished', symbol: 'm7♭5', tones: [R, b3, b5, b7] },
  { id: 'dim7', name: 'Diminished 7th', symbol: '°7', tones: [R, b3, b5, bb7] },
  { id: 'mMaj7', name: 'Minor-major 7th', symbol: 'm(maj7)', tones: [R, b3, P5, M7] },
  { id: 'maj7s5', name: 'Augmented major 7th', symbol: 'maj7♯5', tones: [R, M3, s5, M7] },
  { id: '7sus4', name: 'Dominant 7 sus4', symbol: '7sus4', tones: [R, P4, P5, b7] },
];

// ---------- Roots and spelling ----------

/** Preferred spelling for each pitch class, with an enharmonic alternative. */
const ROOT_SPELLINGS: [Note, Note][] = [
  [{ letter: 'C', acc: 0 }, { letter: 'B', acc: 1 }],
  [{ letter: 'D', acc: -1 }, { letter: 'C', acc: 1 }],
  [{ letter: 'D', acc: 0 }, { letter: 'D', acc: 0 }],
  [{ letter: 'E', acc: -1 }, { letter: 'D', acc: 1 }],
  [{ letter: 'E', acc: 0 }, { letter: 'F', acc: -1 }],
  [{ letter: 'F', acc: 0 }, { letter: 'E', acc: 1 }],
  [{ letter: 'F', acc: 1 }, { letter: 'G', acc: -1 }],
  [{ letter: 'G', acc: 0 }, { letter: 'G', acc: 0 }],
  [{ letter: 'A', acc: -1 }, { letter: 'G', acc: 1 }],
  [{ letter: 'A', acc: 0 }, { letter: 'A', acc: 0 }],
  [{ letter: 'B', acc: -1 }, { letter: 'A', acc: 1 }],
  [{ letter: 'B', acc: 0 }, { letter: 'C', acc: -1 }],
];

/** The twelve roots offered in pickers (preferred spellings). */
export const ROOTS: Note[] = ROOT_SPELLINGS.map(([n]) => n);

const awkwardness = (notes: Note[]) =>
  notes.reduce((sum, n) => sum + (Math.abs(n.acc) >= 2 ? 10 : Math.abs(n.acc)), 0);

/** Choose the root spelling for a pitch class that gives the cleanest spelling of the given tones. */
export function bestRoot(pc: number, tones: { number: number; semitones: number }[]): Note {
  const [primary, alt] = ROOT_SPELLINGS[mod(pc, 12)];
  const spell = (r: Note) => tones.map((t) => transpose(r, t.number, t.semitones));
  return awkwardness(spell(alt)) < awkwardness(spell(primary)) ? alt : primary;
}

export function spellChord(root: Note, quality: ChordQuality): Note[] {
  return quality.tones.map((t) => transpose(root, t.number, t.semitones));
}

/** Chord name for prompts, e.g. "E♭m7". Plain major triads read "C major" rather than a bare "C". */
export function chordSymbol(root: Note, quality: ChordQuality): string {
  return noteName(root) + (quality.symbol || ' major');
}

/** MIDI notes for a chord in close position, optionally inverted (0 = root position). */
/**
 * Chord notes, low to high. Open voicing keeps the bass and lifts the next note up an octave,
 * e.g. C E G → C G E (1 5 3), Cmaj7 → C G B E (1 5 7 3).
 */
export function chordMidi(rootMidi: number, quality: ChordQuality, inversion = 0, open = false): number[] {
  const notes = quality.tones.map((t) => rootMidi + t.semitones);
  for (let i = 0; i < inversion; i++) notes.push(notes.shift()! + 12);
  if (open) notes[1] += 12;
  return notes.sort((a, b) => a - b);
}

export const INVERSION_NAMES = ['Root position', '1st inversion', '2nd inversion', '3rd inversion'];

/** Figured-bass shorthand for each inversion, by chord size. */
export const FIGURED_BASS: Record<number, string[]> = {
  3: ['5/3', '6', '6/4'],
  4: ['7', '6/5', '4/3', '4/2'],
};

// ---------- MIDI helpers ----------

export function midiToOctave(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

/** Spelled name with octave for a MIDI note, using a spelled note for the letter. */
export function spelledWithOctave(note: Note, midi: number): string {
  // Octave numbers follow the letter (B♯3 sounds like C4).
  const naturalMidi = midi - note.acc;
  return noteName(note) + midiToOctave(naturalMidi);
}

export const isBlackKey = (midi: number) => [1, 3, 6, 8, 10].includes(mod(midi, 12));

// ---------- Staff positions ----------

/** Diatonic staff step: C4 = 28, D4 = 29, … B3 = 27. */
export function staffStep(note: Note, midi: number): number {
  return midiToOctave(midi - note.acc) * 7 + LETTERS.indexOf(note.letter);
}

export function stepToNote(step: number, acc: number): Note {
  return { letter: LETTERS[mod(step, 7)], acc };
}

export function stepToMidi(step: number, acc: number): number {
  return 12 * (Math.floor(step / 7) + 1) + LETTER_PC[mod(step, 7)] + acc;
}
