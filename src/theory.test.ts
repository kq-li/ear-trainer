import { describe, expect, it } from 'vitest';
import {
  INTERVALS,
  SEVENTHS,
  TRIADS,
  bestRoot,
  chordMidi,
  noteName,
  spellChord,
  spelledWithOctave,
  staffStep,
  stepToMidi,
  transpose,
  type ChordQuality,
  type Note,
} from './theory';

const n = (letter: Note['letter'], acc = 0): Note => ({ letter, acc });
const q = (list: ChordQuality[], id: string) => list.find((c) => c.id === id)!;
const names = (notes: Note[]) => notes.map(noteName).join(' ');

describe('transpose', () => {
  it('spells intervals by letter', () => {
    const iv = (id: string) => INTERVALS.find((i) => i.id === id)!;
    const up = (root: Note, id: string) => noteName(transpose(root, iv(id).number, iv(id).semitones));
    expect(up(n('C'), 'm3')).toBe('E♭');
    expect(up(n('E', -1), 'M6')).toBe('C');
    expect(up(n('F', 1), 'M3')).toBe('A♯');
    expect(up(n('B'), 'TT')).toBe('E♯');
    expect(up(n('D', -1), 'P8')).toBe('D♭');
    expect(up(n('A'), 'm2')).toBe('B♭');
  });
});

describe('spellChord', () => {
  it('spells triads', () => {
    expect(names(spellChord(n('C'), q(TRIADS, 'maj')))).toBe('C E G');
    expect(names(spellChord(n('F', 1), q(TRIADS, 'min')))).toBe('F♯ A C♯');
    expect(names(spellChord(n('B'), q(TRIADS, 'dim')))).toBe('B D F');
    expect(names(spellChord(n('A', -1), q(TRIADS, 'aug')))).toBe('A♭ C E');
  });

  it('spells sevenths', () => {
    expect(names(spellChord(n('E', -1), q(SEVENTHS, 'm7')))).toBe('E♭ G♭ B♭ D♭');
    expect(names(spellChord(n('B'), q(SEVENTHS, 'm7b5')))).toBe('B D F A');
    expect(names(spellChord(n('C'), q(SEVENTHS, 'dim7')))).toBe('C E♭ G♭ B𝄫');
    expect(names(spellChord(n('G'), q(SEVENTHS, '7')))).toBe('G B D F');
    expect(names(spellChord(n('D', -1), q(SEVENTHS, 'maj7')))).toBe('D♭ F A♭ C');
  });
});

describe('bestRoot', () => {
  it('avoids double accidentals when an enharmonic root is cleaner', () => {
    // D♭°7 is D♭ F♭ A𝄫 C𝄫; C♯°7 is C♯ E G B♭.
    const dim7 = q(SEVENTHS, 'dim7');
    expect(noteName(bestRoot(1, dim7.tones))).toBe('C♯');
    expect(noteName(bestRoot(3, q(TRIADS, 'min').tones))).toBe('E♭');
    expect(noteName(bestRoot(8, q(TRIADS, 'maj').tones))).toBe('A♭');
  });

  it('keeps the preferred spelling when nothing is gained', () => {
    expect(noteName(bestRoot(10, q(SEVENTHS, '7').tones))).toBe('B♭');
  });
});

describe('chordMidi', () => {
  it('inverts by moving the lowest note up an octave', () => {
    const maj7 = q(SEVENTHS, 'maj7');
    expect(chordMidi(60, maj7)).toEqual([60, 64, 67, 71]);
    expect(chordMidi(60, maj7, 1)).toEqual([64, 67, 71, 72]);
    expect(chordMidi(60, maj7, 3)).toEqual([71, 72, 76, 79]);
  });

  it('opens a voicing by lifting the note above the bass an octave, keeping the bass', () => {
    const maj = q(TRIADS, 'maj');
    const maj7 = q(SEVENTHS, 'maj7');
    expect(chordMidi(60, maj, 0, true)).toEqual([60, 67, 76]); // C G E
    expect(chordMidi(60, maj, 1, true)).toEqual([64, 72, 79]); // E C G
    expect(chordMidi(60, maj7, 0, true)).toEqual([60, 67, 71, 76]); // C G B E
    expect(chordMidi(60, maj7, 2, true)).toEqual([67, 72, 76, 83]); // G C E B
  });
});

describe('spelledWithOctave', () => {
  it('uses the letter octave for enharmonic edge cases', () => {
    expect(spelledWithOctave(n('C'), 60)).toBe('C4');
    expect(spelledWithOctave(n('B', 1), 60)).toBe('B♯3');
    expect(spelledWithOctave(n('C', -1), 59)).toBe('C♭4');
  });
});

describe('staff steps', () => {
  it('maps spelled notes to diatonic steps and back', () => {
    expect(staffStep(n('C'), 60)).toBe(28);
    expect(staffStep(n('B', 1), 60)).toBe(27);
    expect(staffStep(n('C', -1), 59)).toBe(28);
    expect(staffStep(n('G'), 43)).toBe(18);
    expect(stepToMidi(28, 0)).toBe(60);
    expect(stepToMidi(27, 1)).toBe(60);
    expect(stepToMidi(34, -1)).toBe(70);
  });
});
