import { describe, expect, it } from 'vitest';
import { noteName } from './theory';
import { TOPICS, defaultSettings, makeQuestion, type Settings } from './topics';

const settings = (patch: Partial<Settings>, topic = TOPICS.sevenths): Settings => ({ ...defaultSettings(topic), ...patch });

describe('makeQuestion with inversions and voicings', () => {
  it('puts the given note in the bass, inside the register range', () => {
    for (let i = 0; i < 200; i++) {
      const voicing = i % 2 ? 'open' : 'close';
      const q = makeQuestion(TOPICS.sevenths, settings({ inversions: true, voicing, items: ['maj7', '7', 'm7', 'm7b5', 'dim7'] }));
      expect(q.reference).toBe(Math.min(...q.midis));
      expect(q.reference).toBeGreaterThanOrEqual(50);
      expect(q.reference).toBeLessThanOrEqual(60);
      // The bass is the chord tone that matches the inversion.
      const bassTone = q.item.tones[q.inversion];
      expect(q.reference - q.rootMidi).toBe(bassTone.semitones);
      // Every note is spelled, and spellings match the sounding pitch.
      expect(q.midis.every((m) => q.spelled.has(m))).toBe(true);
    }
  });

  it('spells a known inverted chord correctly', () => {
    // Find an E♭maj7 in 1st inversion by sampling.
    for (let i = 0; i < 5000; i++) {
      const q = makeQuestion(TOPICS.sevenths, settings({ inversions: true, items: ['maj7', '7'] }));
      if (q.item.id === 'maj7' && noteName(q.root) === 'E♭' && q.inversion === 1) {
        expect(q.midis.map((m) => noteName(q.spelled.get(m)!))).toEqual(['G', 'B♭', 'D', 'E♭']);
        return;
      }
    }
    throw new Error('E♭maj7 1st inversion was never generated');
  });

  it('stays in root position when inversions are off', () => {
    for (let i = 0; i < 50; i++) {
      const q = makeQuestion(TOPICS.triads, settings({}, TOPICS.triads));
      expect(q.inversion).toBe(0);
      expect(q.reference).toBe(q.rootMidi);
    }
  });
});
