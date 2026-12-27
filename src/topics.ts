import type { PlayStyle } from './audio';
import {
  INTERVALS,
  SEVENTHS,
  TRIADS,
  bestRoot,
  chordMidi,
  transpose,
  type ChordQuality,
  type ChordTone,
  type Interval,
  type Note,
} from './theory';

export type TopicId = 'intervals' | 'triads' | 'sevenths';

export interface Item {
  id: string;
  name: string;
  /** Short label for answer buttons. */
  short: string;
  /** Tones above the root, root first. */
  tones: ChordTone[];
  blurb: string;
  /** Song references for intervals: [ascending, descending]. */
  songs?: { up?: string; down?: string };
}

export interface Topic {
  id: TopicId;
  title: string;
  tagline: string;
  items: Item[];
  defaultItems: string[];
  isChord: boolean;
}

// ---------- Items ----------

const INTERVAL_INFO: Record<string, Pick<Item, 'blurb' | 'songs'>> = {
  m2: {
    blurb: 'The smallest step. Tense and close. The ♭9 in jazz chords, and the pull of a leading tone up to its home note.',
    songs: { up: 'Jaws', down: 'Joy to the World' },
  },
  M2: {
    blurb: 'A whole step: the basic step of a major scale. Shows up as the 9th in jazz voicings.',
    songs: { up: 'Happy Birthday (“py” → “birth”)', down: 'Mary Had a Little Lamb' },
  },
  m3: {
    blurb: 'The bottom of a minor chord. Sounds dark and plaintive. The minor pentatonic and the blues lean on it.',
    songs: { up: 'Greensleeves', down: 'Hey Jude' },
  },
  M3: {
    blurb: 'The bottom of a major chord. Bright and settled. The 3rd is the note that tells you whether a chord is major or minor.',
    songs: { up: 'When the Saints Go Marching In', down: 'Swing Low, Sweet Chariot' },
  },
  P4: {
    blurb: 'Open and strong, like a call. The bass often moves up a 4th from one chord to the next (V → I, ii → V).',
    songs: { up: 'Here Comes the Bride', down: 'Eine kleine Nachtmusik' },
  },
  TT: {
    blurb: 'Splits the octave exactly in half. Unstable. It sits between the 3rd and ♭7 of every dominant 7th chord, which is why V7 wants to resolve.',
    songs: { up: 'Maria (West Side Story), The Simpsons theme' },
  },
  P5: {
    blurb: 'Hollow and stable: a power chord. Root motion down a 5th (or up a 4th) is the engine of jazz harmony.',
    songs: { up: 'Twinkle Twinkle Little Star', down: 'The Flintstones (“Flint-stones”)' },
  },
  m6: {
    blurb: 'Bittersweet. It flips to a M3 (6 + 3 = 9 → m6 ↔ M3). The ♭13 in altered dominants.',
    songs: { up: 'The Entertainer (the big leap)' },
  },
  M6: {
    blurb: 'Warm and open. The 6 in a C6 chord, a common jazz tonic instead of maj7. It flips to a m3.',
    songs: { up: 'My Bonnie Lies Over the Ocean', down: 'Nobody Knows the Trouble I’ve Seen' },
  },
  m7: {
    blurb: 'The ♭7 in dominant and minor 7th chords. Bluesy and wants to move. It flips to a M2.',
    songs: { up: 'Somewhere (West Side Story)' },
  },
  M7: {
    blurb: 'A half step short of the octave. Shimmering. The top of a maj7 chord. It flips to a m2.',
    songs: { up: 'Take On Me (chorus)', down: 'I Love You (Cole Porter)' },
  },
  P8: {
    blurb: 'Same note, higher. The easiest interval to hear and a good reference point.',
    songs: { up: 'Somewhere Over the Rainbow' },
  },
};

const intervalItem = (iv: Interval): Item => ({
  id: iv.id,
  name: iv.name,
  short: iv.short,
  tones: [
    { label: '1', number: 1, semitones: 0 },
    { label: iv.short, number: iv.number, semitones: iv.semitones },
  ],
  ...INTERVAL_INFO[iv.id],
});

const TRIAD_BLURBS: Record<string, string> = {
  maj: 'Major 3rd + minor 3rd. Bright and stable. Built on degrees 1, 4 and 5 of a major key (I, IV, V).',
  min: 'Minor 3rd + major 3rd. Darker. Built on degrees 2, 3 and 6 of a major key (ii, iii, vi).',
  dim: 'Two minor 3rds stacked. Tense and unstable. Built on degree 7 of a major key (vii°).',
  aug: 'Two major 3rds stacked. Dreamy and unresolved. It is symmetrical, so there are only 4 different-sounding ones.',
  sus2: 'The 3rd is replaced by the 2nd. Open and neither major nor minor.',
  sus4: 'The 3rd is replaced by the 4th. Feels suspended and usually wants to fall back to the major 3rd.',
};

const SEVENTH_BLURBS: Record<string, string> = {
  maj7: 'Major triad + major 7th. Lush, “home.” The usual I chord in jazz (also IV).',
  '7': 'Major triad + minor 7th. The V chord. Its 3rd and ♭7 form a tritone that wants to resolve. Also the tonic sound of the blues.',
  m7: 'Minor triad + minor 7th. Mellow. The ii in a ii–V–I (also iii and vi).',
  m7b5: 'Diminished triad + minor 7th (a.k.a. ø7). The ii in a minor ii–V–i: Dø7 → G7 → Cm.',
  dim7: 'Three minor 3rds stacked (the 7th is a 𝄫7, the same key as a 6th). Fully symmetrical. Used as a passing chord. Sounds like a rootless 7♭9.',
  mMaj7: 'Minor triad + major 7th. Dark and cinematic (“spy chord”). A tonic minor sound, as in the minor line cliché.',
  maj7s5: 'Augmented triad + major 7th. Bright and mysterious. Comes from the melodic minor scale.',
  '7sus4': 'Dominant 7 with a 4th instead of a 3rd. Floating and modal (Maiden Voyage). Often resolves to a plain V7.',
};

const chordItem = (q: ChordQuality, blurbs: Record<string, string>, label: string): Item => ({
  id: q.id,
  name: q.name,
  short: label,
  tones: q.tones,
  blurb: blurbs[q.id],
});

/** Chords whose inversions all sound the same (stacked equal intervals). */
export const SYMMETRIC = new Set(['aug', 'dim7']);

export const QUALITY_BY_ID = new Map<string, ChordQuality>([...TRIADS, ...SEVENTHS].map((q) => [q.id, q]));

export const TOPICS: Record<TopicId, Topic> = {
  intervals: {
    id: 'intervals',
    title: 'Intervals',
    tagline: 'The distance between two notes',
    items: INTERVALS.map(intervalItem),
    defaultItems: ['M2', 'M3', 'P4', 'P5', 'P8'],
    isChord: false,
  },
  triads: {
    id: 'triads',
    title: 'Triads',
    tagline: 'Three-note chords built from 3rds',
    items: TRIADS.map((q) => chordItem(q, TRIAD_BLURBS, q.symbol || 'maj')),
    defaultItems: ['maj', 'min', 'dim', 'aug'],
    isChord: true,
  },
  sevenths: {
    id: 'sevenths',
    title: 'Seventh chords',
    tagline: 'The basic sound of jazz harmony',
    items: SEVENTHS.map((q) => chordItem(q, SEVENTH_BLURBS, q.symbol)),
    defaultItems: ['maj7', '7', 'm7', 'm7b5', 'dim7'],
    isChord: true,
  },
};

// ---------- Practice settings ----------

export type Mode = 'identify' | 'transcribe' | 'spell' | 'sing';
export type Direction = 'asc' | 'desc' | 'harm';
export type Register = 'low' | 'mid' | 'high';
export type ChordStyle = 'block' | 'arpeggio';
export type Input = 'keyboard' | 'staff';
export type Voicing = 'close' | 'open';
/** What Identify asks about when inversions are on. */
export type IdentifyTarget = 'quality' | 'inversion' | 'both';

export interface Settings {
  mode: Mode;
  items: string[];
  directions: Direction[];
  chordStyle: ChordStyle;
  inversions: boolean;
  identify: IdentifyTarget;
  input: Input;
  register: Register;
  voicing: Voicing;
  /** Sound notes as you enter them in Transcribe. Off makes it a pure ear exercise. */
  inputSound: boolean;
}

export const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: 'identify', label: 'Identify', hint: 'Listen and name what you hear.' },
  { id: 'transcribe', label: 'Transcribe', hint: 'Listen and write down the notes. The first note is given.' },
  { id: 'sing', label: 'Sing', hint: 'Hear a note, sing the target, then check yourself.' },
  { id: 'spell', label: 'Spell', hint: 'Theory: write it out from its name.' },
];

/** Range for the given (reference) note, by register. Chosen to sit comfortably for most voices. */
const REGISTER_RANGE: Record<Register, [number, number]> = {
  low: [43, 53], // G2–F3
  mid: [50, 60], // D3–C4
  high: [57, 67], // A3–G4
};

export function defaultSettings(topic: Topic): Settings {
  return {
    mode: 'identify',
    items: topic.defaultItems,
    directions: ['asc'],
    chordStyle: 'arpeggio',
    inversions: false,
    identify: 'quality',
    input: 'keyboard',
    register: 'mid',
    voicing: 'close',
    inputSound: true,
  };
}

// ---------- Questions ----------

export interface Question {
  item: Item;
  /** Given note: the first note heard for intervals, the bass (lowest note) for chords. */
  reference: number;
  /** All notes, in the order they are played (low to high for chords). */
  midis: number[];
  /** Spelling for each MIDI note in the question. */
  spelled: Map<number, Note>;
  /** Spelled root of the chord, or lower note of the interval. */
  root: Note;
  /** MIDI note of the chord root (for intervals, the lower note). */
  rootMidi: number;
  style: PlayStyle;
  direction?: Direction;
  inversion: number;
}

const rand = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1));
const pick = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];

/** Spelling for every note of a chord voiced from `rootMidi`. */
export function spellVoicing(root: Note, rootMidi: number, quality: ChordQuality, midis: number[]): Map<number, Note> {
  return new Map(
    midis.map((m) => {
      const tone = quality.tones.find((t) => t.semitones === (((m - rootMidi) % 12) + 12) % 12)!;
      return [m, transpose(root, tone.number, tone.semitones)];
    }),
  );
}

export function makeQuestion(topic: Topic, s: Settings, previous?: Question): Question {
  let pool = topic.items.filter((i) => s.items.includes(i.id));
  // Drilling inversions alone is meaningless for symmetric chords, so leave them out when there are others.
  if (topic.isChord && s.inversions && s.mode === 'identify' && s.identify === 'inversion') {
    const asymmetric = pool.filter((i) => !SYMMETRIC.has(i.id));
    if (asymmetric.length) pool = asymmetric;
  }
  let item = pick(pool);
  // Avoid repeating the same item twice in a row when there is a choice.
  if (pool.length > 1 && previous && item.id === previous.item.id) item = pick(pool.filter((i) => i !== item));

  const [lo, hi] = REGISTER_RANGE[s.register];
  const reference = rand(lo, hi);

  if (!topic.isChord) {
    // Singing and spelling need a starting note, so "together" doesn't apply there.
    const usable = s.mode === 'identify' || s.mode === 'transcribe' ? s.directions : s.directions.filter((d) => d !== 'harm');
    const direction: Direction = usable.length ? pick(usable) : 'asc';
    const semis = item.tones[1].semitones;
    const low = direction === 'desc' ? reference - semis : reference;
    const high = low + semis;
    // Spell from the lower note so the interval name always matches the letters.
    const root = bestRoot(low, item.tones);
    const upper = transpose(root, item.tones[1].number, semis);
    const spelled = new Map([
      [low, root],
      [high, upper],
    ]);
    const midis = direction === 'desc' ? [high, low] : [low, high];
    return {
      item,
      reference: midis[0],
      midis,
      spelled,
      root,
      rootMidi: low,
      style: direction === 'harm' ? 'harmonic' : 'melodic',
      direction,
      inversion: 0,
    };
  }

  const quality = QUALITY_BY_ID.get(item.id)!;
  const inversion = s.inversions ? rand(0, quality.tones.length - 1) : 0;
  // The register applies to the bass note, so inversions sit in the same range as root-position chords.
  const rootMidi = reference - quality.tones[inversion].semitones;
  const root = bestRoot(rootMidi, quality.tones);
  const midis = chordMidi(rootMidi, quality, inversion, s.voicing === 'open');
  return {
    item,
    reference: midis[0],
    midis,
    spelled: spellVoicing(root, rootMidi, quality, midis),
    root,
    rootMidi,
    style: s.chordStyle === 'block' ? 'harmonic' : 'arpeggio-block',
    inversion,
  };
}
