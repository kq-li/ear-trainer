import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { piano } from '../audio';
import { Keyboard, type KeyMark } from '../components/Keyboard';
import {
  ROOTS,
  SEVENTHS,
  TRIADS,
  chordMidi,
  chordSymbol,
  noteName,
  pitchClass,
  transpose,
  type Note,
} from '../theory';
import { QUALITY_BY_ID, type Item, type Topic } from '../topics';

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];

/** Example notes for an item from a spelled root. */
function example(root: Note, rootMidi: number, item: Item) {
  return item.tones.map((t) => ({ midi: rootMidi + t.semitones, note: transpose(root, t.number, t.semitones) }));
}

function MiniKeyboard({ notes }: { notes: { midi: number; note: Note }[] }) {
  const low = 12 * Math.floor(notes[0].midi / 12);
  const top = Math.max(...notes.map((n) => n.midi));
  const high = 12 * Math.ceil((top + 1) / 12);
  const marks = new Map<number, KeyMark>(notes.map((n, i) => [n.midi, i === 0 ? 'root' : 'highlight']));
  const labels = new Map(notes.map((n) => [n.midi, noteName(n.note)]));
  return <Keyboard low={low} high={high} marks={marks} labels={labels} compact />;
}

function ItemCard({ item, root, rootMidi, isChord }: { item: Item; root: Note; rootMidi: number; isChord: boolean }) {
  const notes = example(root, rootMidi, item);
  const midis = notes.map((n) => n.midi);
  const title = isChord ? chordSymbol(root, QUALITY_BY_ID.get(item.id)!) : `${noteName(notes[0].note)} → ${noteName(notes[1].note)}`;

  return (
    <section class="card item-card">
      <div class="item-head">
        <h3>
          {item.name} <span class="muted">({item.short})</span>
        </h3>
        <span class="example">{title}</span>
      </div>
      <p class="formula">{isChord ? item.tones.map((t) => t.label).join(' – ') : `${item.tones[1].semitones} half steps`}</p>
      <MiniKeyboard notes={notes} />
      <div class="row wrap">
        {isChord ? (
          <>
            <button class="btn small" onClick={() => piano.play(midis, 'arpeggio-block')}>
              ▶ Arpeggio
            </button>
            <button class="btn small" onClick={() => piano.play(midis, 'harmonic')}>
              ▶ Block
            </button>
            <button
              class="btn small"
              onClick={() => {
                const q = QUALITY_BY_ID.get(item.id)!;
                piano.playSequence(q.tones.map((_, inv) => chordMidi(rootMidi, q, inv)), 1.1);
              }}
            >
              ▶ Inversions
            </button>
          </>
        ) : (
          <>
            <button class="btn small" onClick={() => piano.play(midis, 'melodic')}>
              ▶ Up
            </button>
            <button class="btn small" onClick={() => piano.play([...midis].reverse(), 'melodic')}>
              ▶ Down
            </button>
            <button class="btn small" onClick={() => piano.play(midis, 'harmonic')}>
              ▶ Together
            </button>
          </>
        )}
      </div>
      <p>{item.blurb}</p>
      {item.songs && (
        <ul class="songs">
          {item.songs.up && (
            <li>
              <span class="muted">↑</span> {item.songs.up}
            </li>
          )}
          {item.songs.down && (
            <li>
              <span class="muted">↓</span> {item.songs.down}
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

/** The chords built on each degree of the major scale, in the chosen key. */
function DiatonicChords({ root, rootMidi, sevenths }: { root: Note; rootMidi: number; sevenths: boolean }) {
  const qualities = sevenths ? SEVENTHS : TRIADS;
  const numerals = sevenths
    ? ['Imaj7', 'iim7', 'iiim7', 'IVmaj7', 'V7', 'vim7', 'viim7♭5']
    : ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
  const size = sevenths ? 4 : 3;

  const chords = MAJOR_SCALE.map((_, degree) => {
    const idx = Array.from({ length: size }, (_, k) => degree + 2 * k);
    const midis = idx.map((i) => rootMidi + MAJOR_SCALE[i % 7] + 12 * Math.floor(i / 7));
    const chordRoot = transpose(root, degree + 1, MAJOR_SCALE[degree]);
    const shape = midis.map((m) => m - midis[0]).join(',');
    const quality = qualities.find((q) => q.tones.map((t) => t.semitones).join(',') === shape)!;
    return { midis, name: noteName(chordRoot) + quality.symbol, numeral: numerals[degree] };
  });

  const ii = chords[1].midis;
  const v = chords[4].midis.map((m) => m - 12);
  const i = chords[0].midis;

  return (
    <section class="card">
      <h3>Chords in a major key</h3>
      <p>
        Stack 3rds using only the notes of the {noteName(root)} major scale and you get one {sevenths ? 'seventh chord' : 'triad'} on
        each degree. Roman numerals name the degree: uppercase for major, lowercase for minor.
      </p>
      <div class="diatonic">
        {chords.map((c) => (
          <button class="btn chord-btn" key={c.numeral} onClick={() => piano.play(c.midis, 'harmonic')}>
            <span class="numeral">{c.numeral}</span>
            <span class="muted small">{c.name}</span>
          </button>
        ))}
      </div>
      <div class="row wrap">
        <button class="btn small" onClick={() => piano.playSequence([...chords.map((c) => c.midis), chords[0].midis.map((m) => m + 12)], 0.9)}>
          ▶ Play all
        </button>
        {sevenths && (
          <button class="btn small" onClick={() => piano.playSequence([ii, v, i], 1.2)}>
            ▶ ii–V–I
          </button>
        )}
      </div>
      {sevenths && (
        <p class="muted">
          The ii–V–I ({chords[1].name} → {chords[4].name} → {chords[0].name}) is the most common progression in jazz. Hearing
          m7 → 7 → maj7 is the foundation for the progression work coming later.
        </p>
      )}
    </section>
  );
}

const INTROS: Record<Topic['id'], ComponentChildren> = {
  intervals: (
    <>
      <p>
        An <strong>interval</strong> is the distance between two notes. The <em>number</em> comes from counting letter names
        (C→E is a 3rd: C, D, E). The <em>quality</em> (major, minor, perfect) comes from the exact number of half steps.
      </p>
      <p>
        <strong>Melodic</strong> intervals are played one note after the other. <strong>Harmonic</strong> intervals are played
        together. Practice both.
      </p>
      <p>
        <strong>Singer’s tip:</strong> tie each interval to the start of a song you already know. The songs below are
        suggestions. Songs you love will stick better.
      </p>
      <p>
        <strong>Inversions:</strong> flip an interval (move the bottom note up an octave) and the two numbers add up to 9.
        Major becomes minor and perfect stays perfect. M3 ↔ m6, P4 ↔ P5, m7 ↔ M2, TT ↔ TT.
      </p>
    </>
  ),
  triads: (
    <>
      <p>
        A <strong>triad</strong> is a root with two 3rds stacked on top: <em>root, 3rd, 5th</em>. The 3rd decides major or
        minor. The 5th is perfect, diminished (♭5) or augmented (♯5).
      </p>
      <p>
        <strong>Inversions</strong> keep the same notes with a different one in the bass. 1st inversion has the 3rd on the
        bottom, 2nd inversion has the 5th. The quality doesn’t change, so train your ear to hear through the inversions.
      </p>
      <p>
        <strong>Sing it:</strong> arpeggiate 1–3–5–3–1 on each quality. Singing the chord tones is the fastest way to
        internalize them.
      </p>
    </>
  ),
  sevenths: (
    <>
      <p>
        Stack one more 3rd on a triad and you get a <strong>seventh chord</strong>: <em>1, 3, 5, 7</em>. Jazz harmony is
        built on seventh chords, not triads.
      </p>
      <p>
        Name them as <em>triad + kind of 7th</em>. maj7 = major triad + M7. Dominant 7 = major triad + m7. m7 = minor triad +
        m7. m7♭5 = diminished triad + m7. °7 = diminished triad + diminished 7th.
      </p>
      <p>
        <strong>Guide tones:</strong> the 3rd and 7th give a chord its character. Pianists often leave out the 5th (and
        even the root). Listen for the 3rd and 7th.
      </p>
    </>
  ),
};

export function Learn({ topic }: { topic: Topic }) {
  const [root, setRoot] = useState<Note>(ROOTS[0]);
  const pc = pitchClass(root);
  // Keep examples centred around middle C.
  const rootMidi = (pc <= 6 ? 60 : 48) + pc;

  return (
    <main class="page">
      <nav class="topbar">
        <a href="#/" class="back">
          ‹ Home
        </a>
        <a class="btn small primary" href={`#/practice/${topic.id}`}>
          Practice ›
        </a>
      </nav>
      <h1>{topic.title}</h1>
      <section class="card intro">{INTROS[topic.id]}</section>

      <div class="root-picker" role="radiogroup" aria-label="Root">
        <span class="muted small">Root</span>
        <div class="chips">
          {ROOTS.map((r) => (
            <button
              key={noteName(r)}
              class={`chip${r === root ? ' on' : ''}`}
              role="radio"
              aria-checked={r === root}
              onClick={() => setRoot(r)}
            >
              {noteName(r)}
            </button>
          ))}
        </div>
      </div>

      {topic.items.map((item) => (
        <ItemCard key={item.id} item={item} root={root} rootMidi={rootMidi} isChord={topic.isChord} />
      ))}

      {topic.isChord && <DiatonicChords root={root} rootMidi={rootMidi} sevenths={topic.id === 'sevenths'} />}
    </main>
  );
}
