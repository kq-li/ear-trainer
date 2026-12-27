import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { piano } from '../audio';
import { Keyboard, type KeyMark } from '../components/Keyboard';
import { Staff } from '../components/Staff';
import {
  FIGURED_BASS,
  INVERSION_NAMES,
  ROOTS,
  SEVENTHS,
  TRIADS,
  chordMidi,
  chordSymbol,
  noteName,
  pitchClass,
  staffStep,
  transpose,
  type Note,
} from '../theory';
import { QUALITY_BY_ID, spellVoicing, type Item, type Topic } from '../topics';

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

/** Small read-only grand staff: chords stacked in one column, intervals as two notes in sequence. */
function MiniStaff({ notes, stacked }: { notes: { midi: number; note: Note }[]; stacked: boolean }) {
  const staffNotes = notes.map((n, i) => ({ step: staffStep(n.note, n.midi), acc: n.note.acc, column: stacked ? 0 : i }));
  return (
    <div class="staff-wrap learn-staff">
      <Staff notes={staffNotes} columns={stacked ? 1 : 2} />
    </div>
  );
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
      <MiniStaff notes={notes} stacked={isChord} />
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

/** Every inversion of one chord quality in the chosen key, with slash names and figured bass. */
function Inversions({ root, rootMidi, topic }: { root: Note; rootMidi: number; topic: Topic }) {
  const [qualityId, setQualityId] = useState(topic.items[0].id);
  const quality = QUALITY_BY_ID.get(qualityId)!;
  const size = quality.tones.length;
  const inversions = quality.tones.map((tone, inv) => {
    const midis = chordMidi(rootMidi, quality, inv);
    const spelled = spellVoicing(root, rootMidi, quality, midis);
    const bass = noteName(spelled.get(midis[0])!);
    const name = inv ? `${noteName(root)}${quality.symbol}/${bass}` : chordSymbol(root, quality);
    return { inv, tone, midis, name, notes: midis.map((m) => ({ midi: m, note: spelled.get(m)! })) };
  });

  return (
    <section class="card">
      <h3>Inversions</h3>
      <p>
        An inversion uses the same notes with a different one in the bass. <strong>Root position</strong> has the root on
        the bottom, <strong>1st inversion</strong> the 3rd, <strong>2nd inversion</strong> the 5th
        {size === 4 && (
          <>
            , and <strong>3rd inversion</strong> the 7th
          </>
        )}
        .
      </p>
      <p>
        Lead sheets write inversions as <strong>slash chords</strong>: C/E means a C chord with E in the bass. The small
        numbers are classical <em>figured bass</em> ({FIGURED_BASS[size].slice(1).join(', ')}).
      </p>
      <p>
        <strong>Listening tip:</strong> the quality doesn’t change, so listen to the bass and ask which chord tone it is.
        Root position sounds grounded. 1st inversion sounds lighter. 2nd inversion sounds unsettled, like it wants to move.
      </p>
      <div class="chips">
        {topic.items.map((i) => (
          <button key={i.id} class={`chip${i.id === qualityId ? ' on' : ''}`} onClick={() => setQualityId(i.id)}>
            {i.short}
          </button>
        ))}
      </div>
      <div class="inversion-row">
        {inversions.map((x) => (
          <button key={x.inv} class="btn inversion-cell" onClick={() => piano.play(x.midis, 'arpeggio-block')}>
            <span>
              {INVERSION_NAMES[x.inv]} <span class="muted small">{FIGURED_BASS[size][x.inv]}</span>
            </span>
            <span class="example">{x.name}</span>
            <MiniStaff notes={x.notes} stacked />
            <span class="muted small">bass: {x.tone.label}</span>
          </button>
        ))}
      </div>
      <button class="btn small" onClick={() => piano.playSequence(inversions.map((x) => x.midis), 1.1)}>
        ▶ Play all inversions
      </button>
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
        <a class="btn small primary" href={`#/practice/${topic.id}`} onClick={() => void piano.unlock()}>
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

      {topic.isChord && <Inversions root={root} rootMidi={rootMidi} topic={topic} />}
      {topic.isChord && <DiatonicChords root={root} rootMidi={rootMidi} sevenths={topic.id === 'sevenths'} />}
    </main>
  );
}
