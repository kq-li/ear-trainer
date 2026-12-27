import { useEffect, useRef, useState } from 'preact/hooks';
import { piano } from '../audio';
import { Keyboard, type KeyMark } from '../components/Keyboard';
import { INVERSION_NAMES, chordMidi, chordSymbol, mod, noteName, spelledWithOctave } from '../theory';
import { loadSettings, saveSettings } from '../storage';
import {
  MODES,
  QUALITY_BY_ID,
  makeQuestion,
  type Direction,
  type Item,
  type Question,
  type Settings,
  type Topic,
} from '../topics';

type Phase = 'idle' | 'asking' | 'answered';

interface Option<T extends string> {
  id: T;
  label: string;
}

function Segmented<T extends string>({ options, value, onChange }: { options: Option<T>[]; value: T; onChange: (v: T) => void }) {
  return (
    <div class="segmented">
      {options.map((o) => (
        <button key={o.id} class={o.id === value ? 'on' : ''} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Multi-select chips that never allow an empty selection. */
function Chips<T extends string>({ options, value, onChange }: { options: Option<T>[]; value: T[]; onChange: (v: T[]) => void }) {
  const toggle = (id: T) => {
    const next = value.includes(id) ? value.filter((v) => v !== id) : [...value, id];
    if (next.length) onChange(options.map((o) => o.id).filter((o) => next.includes(o)));
  };
  return (
    <div class="chips">
      {options.map((o) => (
        <button key={o.id} class={`chip${value.includes(o.id) ? ' on' : ''}`} onClick={() => toggle(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const DIRECTIONS: Option<Direction>[] = [
  { id: 'asc', label: '↑ Up' },
  { id: 'desc', label: '↓ Down' },
  { id: 'harm', label: 'Together' },
];

const nameOf = (q: Question, midi: number) => spelledWithOctave(q.spelled.get(midi)!, midi);

/** Keyboard range: wide enough for the answer, based only on the given note so it doesn't give the answer away. */
function rangeFor(q: Question): [number, number] {
  const low = q.direction === 'desc' ? 12 * Math.floor((q.reference - 12) / 12) : 12 * Math.floor(Math.min(...q.midis) / 12);
  const high = Math.max(low + 24, 12 * Math.ceil((Math.max(...q.midis) + 1) / 12));
  return [low, high];
}

/** Full answer text, e.g. "Major 6th: E♭3 → C4" or "E♭m7 (E♭ G♭ B♭ D♭), 1st inversion". */
function answerText(topic: Topic, q: Question): string {
  if (!topic.isChord) return `${q.item.name}: ${q.midis.map((m) => nameOf(q, m)).join(q.direction === 'harm' ? ' + ' : ' → ')}`;
  const quality = QUALITY_BY_ID.get(q.item.id)!;
  const notes = [...q.midis].sort((a, b) => a - b).map((m) => noteName(q.spelled.get(m)!));
  const inv = q.inversion ? `, ${INVERSION_NAMES[q.inversion].toLowerCase()}` : '';
  return `${chordSymbol(q.root, quality)} (${notes.join(' ')})${inv}`;
}

function promptText(topic: Topic, s: Settings, q: Question): string {
  const ref = nameOf(q, q.reference);
  const symbol = topic.isChord ? chordSymbol(q.root, QUALITY_BY_ID.get(q.item.id)!) : '';
  const way = q.direction === 'desc' ? 'below' : 'above';
  switch (s.mode) {
    case 'identify':
      return 'What do you hear?';
    case 'transcribe':
      if (topic.isChord) return `The root is ${ref}. Find the other notes.`;
      return `The ${q.direction === 'harm' ? 'lower' : 'first'} note is ${ref}. Find the other note.`;
    case 'spell':
      return topic.isChord ? `Build ${symbol} on ${ref}.` : `Find the ${q.item.name.toLowerCase()} ${way} ${ref}.`;
    case 'sing':
      return topic.isChord
        ? `Sing ${symbol} from the root: ${q.item.tones.map((t) => t.label).join(' – ')}`
        : `Sing a ${q.item.name.toLowerCase()} ${q.direction === 'desc' ? 'down' : 'up'}.`;
  }
}

export function Practice({ topic }: { topic: Topic }) {
  const [settings, setSettings] = useState(() => loadSettings(topic));
  const [phase, setPhase] = useState<Phase>('idle');
  const [q, setQ] = useState<Question | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState<boolean | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const [loading, setLoading] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const clearTimer = () => window.clearTimeout(timer.current);
  useEffect(() => () => (clearTimer(), piano.stop()), []);

  const mode = settings.mode;
  const usesKeyboard = mode === 'transcribe' || mode === 'spell';

  const update = (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveSettings(topic, next);
    clearTimer();
    piano.stop();
    setPhase('idle');
    setQ(null);
  };

  const playPrompt = (question: Question) => {
    if (mode === 'sing') piano.play([question.reference], 'melodic');
    else if (mode !== 'spell') piano.play(question.midis, question.style);
  };

  const next = () => {
    clearTimer();
    const nq = makeQuestion(topic, settings, q ?? undefined);
    setQ(nq);
    setSelected(new Set());
    setPicked(null);
    setCorrect(null);
    setPhase('asking');
    playPrompt(nq);
  };

  const start = async () => {
    setLoading(true);
    await piano.unlock();
    setLoading(false);
    next();
  };

  const finish = (ok: boolean) => {
    setCorrect(ok);
    setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }));
    setPhase('answered');
  };

  // ----- Identify -----

  /** The notes an item would produce in the current question, for comparing answers. */
  const midisFor = (item: Item): number[] => {
    if (!q) return [];
    if (!topic.isChord) {
      const semis = item.tones[1].semitones;
      return q.direction === 'desc' ? [q.reference, q.reference - semis] : [q.reference, q.reference + semis];
    }
    const quality = QUALITY_BY_ID.get(item.id)!;
    return chordMidi(q.reference, quality, Math.min(q.inversion, quality.tones.length - 1));
  };

  const choose = (item: Item) => {
    if (!q) return;
    if (phase === 'answered') {
      piano.play(midisFor(item), q.style);
      return;
    }
    const ok = item.id === q.item.id;
    setPicked(item.id);
    finish(ok);
    if (ok) timer.current = window.setTimeout(next, 1300);
  };

  // ----- Transcribe / Spell -----

  const tapKey = (midi: number) => {
    void piano.tap(midi);
    if (!q || phase !== 'asking' || midi === q.reference) return;
    const s = new Set(selected);
    if (s.has(midi)) s.delete(midi);
    else s.add(midi);
    setSelected(s);
  };

  const check = (giveUp = false) => {
    if (!q) return;
    let ok = false;
    if (!giveUp) {
      if (topic.isChord) {
        const want = new Set(q.midis.map((m) => mod(m, 12)));
        const got = new Set([q.reference, ...selected].map((m) => mod(m, 12)));
        ok = want.size === got.size && [...want].every((p) => got.has(p));
      } else {
        const target = q.midis.find((m) => m !== q.reference)!;
        ok = selected.size === 1 && selected.has(target);
      }
    }
    finish(ok);
    piano.play(q.midis, q.style);
  };

  // ----- Keyboard marks -----

  const keyboardMarks = (): { marks: Map<number, KeyMark>; labels: Map<number, string> } => {
    const marks = new Map<number, KeyMark>();
    const labels = new Map<number, string>();
    if (!q) return { marks, labels };
    if (phase === 'asking') {
      selected.forEach((m) => marks.set(m, 'selected'));
    } else {
      const answerPcs = new Map(q.midis.map((m) => [mod(m, 12), m]));
      for (const m of q.midis) {
        const hit = [...selected].some((s) => (topic.isChord ? mod(s, 12) === mod(m, 12) : s === m));
        marks.set(m, !usesKeyboard ? 'highlight' : hit ? 'correct' : 'missed');
        labels.set(m, noteName(q.spelled.get(m)!));
      }
      selected.forEach((s) => {
        const match = topic.isChord ? answerPcs.get(mod(s, 12)) : q.midis.includes(s) ? s : undefined;
        if (match === undefined) marks.set(s, 'wrong');
        else if (!marks.has(s)) {
          marks.set(s, 'correct');
          labels.set(s, noteName(q.spelled.get(match)!));
        }
      });
    }
    marks.set(q.reference, 'root');
    labels.set(q.reference, noteName(q.spelled.get(q.reference)!));
    return { marks, labels };
  };

  const pool = topic.items.filter((i) => settings.items.includes(i.id));
  const showKeyboard = q && (usesKeyboard || phase === 'answered');
  const { marks, labels } = keyboardMarks();
  const range = q ? rangeFor(q) : [48, 72];

  return (
    <main class="page practice">
      <nav class="topbar">
        <a href="#/" class="back">
          ‹ Home
        </a>
        <span class="score" aria-label="Score">
          {score.total ? `${score.right} / ${score.total}` : ''}
        </span>
        <a class="btn small" href={`#/learn/${topic.id}`}>
          Learn
        </a>
      </nav>

      <h1>{topic.title}</h1>

      <Segmented options={MODES} value={mode} onChange={(m) => update({ mode: m })} />
      <p class="muted small mode-hint">{MODES.find((m) => m.id === mode)!.hint}</p>

      <button class="settings-toggle" onClick={() => setShowSettings(!showSettings)} aria-expanded={showSettings}>
        {showSettings ? '▾' : '▸'} Settings <span class="muted small">({pool.map((i) => i.short).join(', ')})</span>
      </button>
      {showSettings && (
        <section class="card settings">
          <label>{topic.isChord ? 'Chords' : 'Intervals'}</label>
          <Chips
            options={topic.items.map((i) => ({ id: i.id, label: i.short }))}
            value={settings.items}
            onChange={(items) => update({ items })}
          />
          {!topic.isChord && mode !== 'spell' && mode !== 'sing' && (
            <>
              <label>Direction</label>
              <Chips options={DIRECTIONS} value={settings.directions} onChange={(directions) => update({ directions })} />
            </>
          )}
          {!topic.isChord && (mode === 'spell' || mode === 'sing') && (
            <>
              <label>Direction</label>
              <Chips
                options={DIRECTIONS.slice(0, 2)}
                value={settings.directions.filter((d) => d !== 'harm').length ? settings.directions.filter((d) => d !== 'harm') : ['asc']}
                onChange={(directions) => update({ directions })}
              />
            </>
          )}
          {topic.isChord && mode !== 'sing' && (
            <>
              <label>Playback</label>
              <Segmented
                options={[
                  { id: 'arpeggio', label: 'Arpeggio + block' },
                  { id: 'block', label: 'Block only' },
                ]}
                value={settings.chordStyle}
                onChange={(chordStyle) => update({ chordStyle })}
              />
            </>
          )}
          {topic.isChord && mode === 'identify' && (
            <>
              <label>Inversions</label>
              <Segmented
                options={[
                  { id: 'off', label: 'Root position' },
                  { id: 'on', label: 'Mixed inversions' },
                ]}
                value={settings.inversions ? 'on' : 'off'}
                onChange={(v) => update({ inversions: v === 'on' })}
              />
            </>
          )}
          <label>Register</label>
          <Segmented
            options={[
              { id: 'low', label: 'Low' },
              { id: 'mid', label: 'Mid' },
              { id: 'high', label: 'High' },
            ]}
            value={settings.register}
            onChange={(register) => update({ register })}
          />
        </section>
      )}

      {phase === 'idle' || !q ? (
        <div class="start">
          <button class="btn primary big" onClick={start} disabled={loading}>
            {loading ? 'Loading sounds…' : 'Start'}
          </button>
        </div>
      ) : (
        <section class="question">
          <p class="prompt">{promptText(topic, settings, q)}</p>

          <div class="row wrap center">
            {mode === 'sing' ? (
              <button class="btn" onClick={() => piano.play([q.reference], 'melodic')}>
                ▶ Starting note
              </button>
            ) : (
              mode !== 'spell' && (
                <button class="btn" onClick={() => piano.play(q.midis, q.style)}>
                  ▶ Replay
                </button>
              )
            )}
            {mode === 'transcribe' && (
              <button class="btn" onClick={() => piano.tap(q.reference)}>
                ▶ {topic.isChord ? 'Root' : 'Given note'}
              </button>
            )}
          </div>

          {mode === 'identify' && (
            <div class="answers">
              {pool.map((item) => {
                const state =
                  phase === 'answered'
                    ? item.id === q.item.id
                      ? 'correct'
                      : item.id === picked
                        ? 'wrong'
                        : ''
                    : '';
                return (
                  <button key={item.id} class={`btn answer ${state}`} onClick={() => choose(item)}>
                    <span class="answer-short">{item.short}</span>
                    <span class="answer-name">{item.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {showKeyboard && <Keyboard low={range[0]} high={range[1]} marks={marks} labels={labels} focus={q.reference} onTap={tapKey} />}

          {phase === 'answered' && (
            <div class={`result ${mode === 'sing' ? '' : correct ? 'good' : 'bad'}`}>
              <strong>{mode === 'sing' ? 'Answer' : correct ? 'Correct!' : 'Not quite.'}</strong> {answerText(topic, q)}
              {mode === 'identify' && !correct && <div class="muted small">Tap any answer to hear it and compare.</div>}
            </div>
          )}

          <div class="row wrap center actions">
            {phase === 'asking' && usesKeyboard && (
              <>
                <button class="btn" onClick={() => check(true)}>
                  Show answer
                </button>
                <button class="btn primary" onClick={() => check()} disabled={!selected.size}>
                  Check
                </button>
              </>
            )}
            {phase === 'asking' && mode === 'sing' && (
              <button
                class="btn primary"
                onClick={() => {
                  setPhase('answered');
                  piano.play(q.midis, topic.isChord ? 'melodic' : q.style);
                }}
              >
                Check
              </button>
            )}
            {phase === 'answered' && mode === 'sing' && correct === null && (
              <>
                <button class="btn bad" onClick={() => (finish(false), next())}>
                  ✗ Not quite
                </button>
                <button class="btn good" onClick={() => (finish(true), next())}>
                  ✓ Got it
                </button>
              </>
            )}
            {phase === 'answered' && (mode !== 'sing' || correct !== null) && (
              <button class="btn primary" onClick={next}>
                Next ›
              </button>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
