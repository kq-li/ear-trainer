import { useEffect, useRef, useState } from 'preact/hooks';
import { piano } from '../audio';
import { AnswerKeyboard, KeyboardAnswer } from '../components/KeyboardAnswer';
import { StaffAnswer } from '../components/StaffAnswer';
import { FIGURED_BASS, INVERSION_NAMES, chordMidi, chordSymbol, noteName, spelledWithOctave } from '../theory';
import { loadSettings, saveSettings } from '../storage';
import {
  MODES,
  QUALITY_BY_ID,
  SYMMETRIC,
  makeQuestion,
  type Direction,
  type IdentifyTarget,
  type Item,
  type Question,
  type Settings,
  type Topic,
} from '../topics';

type Phase = 'idle' | 'asking' | 'answered';

/** Pause after a correct answer before the next question. */
const AUTO_ADVANCE_MS = 1000;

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

/** Chord name with slash bass for inversions: "E♭maj7/G", or "C major" in root position. */
function chordName(q: Question): string {
  const quality = QUALITY_BY_ID.get(q.item.id)!;
  if (!q.inversion) return chordSymbol(q.root, quality);
  return `${noteName(q.root)}${quality.symbol}/${noteName(q.spelled.get(q.reference)!)}`;
}

/** Full answer text, e.g. "Major 6th: E♭3 → C4" or "E♭maj7/G (G B♭ D E♭), 1st inversion". */
function answerText(isChord: boolean, q: Question): string {
  if (!isChord) return `${q.item.name}: ${q.midis.map((m) => nameOf(q, m)).join(q.direction === 'harm' ? ' + ' : ' → ')}`;
  const notes = q.midis.map((m) => noteName(q.spelled.get(m)!)).join(' ');
  const inv = q.inversion ? `, ${INVERSION_NAMES[q.inversion].toLowerCase()}` : '';
  return `${chordName(q)} (${notes})${inv}`;
}

function promptText(topic: Topic, s: Settings, target: IdentifyTarget, q: Question): string {
  const ref = nameOf(q, q.reference);
  const way = q.direction === 'desc' ? 'below' : 'above';
  const given = q.inversion ? 'bass' : 'root';
  switch (s.mode) {
    case 'identify':
      if (target === 'inversion') return `${q.item.name} chord. Which inversion?`;
      return target === 'both' ? 'Name the chord and its inversion.' : 'What do you hear?';
    case 'transcribe':
      if (topic.isChord) return `The ${given} is ${ref}. Write the other notes.`;
      return `The ${q.direction === 'harm' ? 'lower' : 'first'} note is ${ref}. Write the other note.`;
    case 'spell':
      if (!topic.isChord) return `Write the ${q.item.name.toLowerCase()} ${way} ${ref}.`;
      return q.inversion ? `Build ${chordName(q)} (${INVERSION_NAMES[q.inversion].toLowerCase()}).` : `Build ${chordName(q)} on ${ref}.`;
    case 'sing': {
      if (!topic.isChord) return `Sing a ${q.item.name.toLowerCase()} ${q.direction === 'desc' ? 'down' : 'up'}.`;
      const label = (m: number) => q.item.tones.find((t) => t.semitones === (m - q.rootMidi + 120) % 12)!.label;
      const order = q.midis.map(label);
      return `Sing ${chordName(q)} from the ${given}: ${order.join(' – ')}`;
    }
  }
}

export function Practice({ topic }: { topic: Topic }) {
  const [settings, setSettings] = useState(() => loadSettings(topic));
  const [phase, setPhase] = useState<Phase>('idle');
  const [q, setQ] = useState<Question | null>(null);
  const [qid, setQid] = useState(0);
  const [pickedItem, setPickedItem] = useState<string | null>(null);
  const [pickedInv, setPickedInv] = useState<number | null>(null);
  const [correct, setCorrect] = useState<boolean | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const [loading, setLoading] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const qidRef = useRef(0);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const clearTimer = () => window.clearTimeout(timer.current);
  /** Advance to a fresh question after `ms`, unless the user has already moved on. */
  const advanceAfter = (ms: number, s = settingsRef.current) => {
    clearTimer();
    const id = qidRef.current;
    timer.current = window.setTimeout(() => qidRef.current === id && next(s), ms);
  };

  useEffect(() => {
    // Audio already unlocked by an earlier tap (e.g. the Practice link): skip the Start button.
    if (piano.unlocked) void start();
    return () => (clearTimer(), piano.stop());
  }, []);

  const mode = settings.mode;
  const writes = mode === 'transcribe' || mode === 'spell';
  const target: IdentifyTarget = topic.isChord && settings.inversions ? settings.identify : 'quality';
  const inputSound = mode !== 'transcribe' || settings.inputSound;
  const inversionCount = topic.isChord ? topic.items[0].tones.length : 0;

  /** Save a settings change. A running session continues with a fresh question instead of going back to Start. */
  const update = (patch: Partial<Settings>) => {
    const ns = { ...settings, ...patch };
    setSettings(ns);
    settingsRef.current = ns;
    saveSettings(topic, ns);
    if (!q) return;
    // Switching between keyboard and staff keeps the current question.
    if (Object.keys(patch).every((k) => k === 'input')) return;
    piano.stop();
    // Debounced, so tapping through several chips plays only one new question.
    if (patch.mode) next(ns);
    else advanceAfter(450, ns);
  };

  const next = (s = settingsRef.current) => {
    clearTimer();
    const mode = s.mode;
    const nq = makeQuestion(topic, s, q ?? undefined);
    qidRef.current += 1;
    setQ(nq);
    setQid((n) => n + 1);
    setPickedItem(null);
    setPickedInv(null);
    setCorrect(null);
    setPhase('asking');
    if (mode === 'sing') piano.play([nq.reference], 'melodic');
    else if (mode !== 'spell') piano.play(nq.midis, nq.style);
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

  /**
   * Called by the keyboard and staff inputs. Plays the real answer to compare, except after a
   * correct transcription (already heard). Correct answers move on after a second; in Spell the
   * answer keeps sounding, since the next question starts silently.
   */
  const submitWritten = (ok: boolean) => {
    if (!q) return;
    finish(ok);
    if (!(ok && mode === 'transcribe')) void piano.play(q.midis, q.style);
    if (ok) advanceAfter(AUTO_ADVANCE_MS);
  };

  // ----- Identify -----

  /** The notes an item (or inversion) would produce in the current question, for comparing answers. */
  const midisFor = (item: Item, inversion: number): number[] => {
    if (!q) return [];
    if (!topic.isChord) {
      const semis = item.tones[1].semitones;
      return q.direction === 'desc' ? [q.reference, q.reference - semis] : [q.reference, q.reference + semis];
    }
    const quality = QUALITY_BY_ID.get(item.id)!;
    return chordMidi(q.rootMidi, quality, Math.min(inversion, quality.tones.length - 1), settings.voicing === 'open');
  };

  const evaluate = (item: string | null, inv: number | null) => {
    if (!q) return;
    if ((target !== 'inversion' && item === null) || (target !== 'quality' && inv === null)) return;
    // Every inversion of a symmetric chord sounds the same, so any inversion answer counts.
    const invOk = target === 'quality' || inv === q.inversion || SYMMETRIC.has(q.item.id);
    const ok = (target === 'inversion' || item === q.item.id) && invOk;
    finish(ok);
    if (ok) advanceAfter(AUTO_ADVANCE_MS);
  };

  const chooseItem = (item: Item) => {
    if (!q) return;
    if (phase === 'answered') return void piano.play(midisFor(item, q.inversion), q.style);
    setPickedItem(item.id);
    evaluate(item.id, pickedInv);
  };

  const chooseInversion = (inv: number) => {
    if (!q) return;
    if (phase === 'answered') return void piano.play(midisFor(q.item, inv), q.style);
    setPickedInv(inv);
    evaluate(pickedItem, inv);
  };

  const answerState = (isAnswer: boolean, isPicked: boolean) =>
    phase === 'answered' ? (isAnswer ? 'correct' : isPicked ? 'wrong' : '') : isPicked ? 'picked' : '';

  const pool = topic.items.filter((i) => settings.items.includes(i.id));
  const singDirections = settings.directions.filter((d) => d !== 'harm');

  return (
    <main class="page practice">
      <nav class="topbar">
        <a href="#/" class="back">
          ‹ Home
        </a>
        <span class="score" aria-label="Score">
          {score.total ? `${score.right} / ${score.total}` : ''}
        </span>
        <span />
      </nav>

      <h1>{topic.title}</h1>

      <Segmented options={MODES} value={mode} onChange={(m) => update({ mode: m })} />
      {writes && (
        <div class="input-toggle">
          <Segmented
            options={[
              { id: 'keyboard', label: 'On keyboard' },
              { id: 'staff', label: 'On staff' },
            ]}
            value={settings.input}
            onChange={(input) => update({ input })}
          />
        </div>
      )}
      <p class="muted small mode-hint">{MODES.find((m) => m.id === mode)!.hint}</p>

      <button class="settings-toggle" onClick={() => setShowSettings(!showSettings)} aria-expanded={showSettings}>
        {showSettings ? '▾' : '▸'} Settings{' '}
        <span class="muted small">
          ({pool.map((i) => i.short).join(', ')}
          {settings.inversions && topic.isChord ? ' · inversions' : ''}
          {settings.voicing === 'open' && topic.isChord ? ' · open' : ''}
          {mode === 'transcribe' && !settings.inputSound ? ' · silent input' : ''})
        </span>
      </button>
      {showSettings && (
        <section class="card settings">
          <label>{topic.isChord ? 'Chords' : 'Intervals'}</label>
          <Chips
            options={topic.items.map((i) => ({ id: i.id, label: i.short }))}
            value={settings.items}
            onChange={(items) => update({ items })}
          />
          {!topic.isChord && (
            <>
              <label>Direction</label>
              {mode === 'spell' || mode === 'sing' ? (
                <Chips
                  options={DIRECTIONS.slice(0, 2)}
                  value={singDirections.length ? singDirections : ['asc']}
                  onChange={(directions) => update({ directions })}
                />
              ) : (
                <Chips options={DIRECTIONS} value={settings.directions} onChange={(directions) => update({ directions })} />
              )}
            </>
          )}
          {topic.isChord && (
            <>
              <label>Inversions</label>
              <Segmented
                options={[
                  { id: 'off', label: 'Root position' },
                  { id: 'on', label: 'All inversions' },
                ]}
                value={settings.inversions ? 'on' : 'off'}
                onChange={(v) => update({ inversions: v === 'on' })}
              />
            </>
          )}
          {topic.isChord && (
            <>
              <label>Voicing</label>
              <Segmented
                options={[
                  { id: 'close', label: 'Close' },
                  { id: 'open', label: 'Open' },
                ]}
                value={settings.voicing}
                onChange={(voicing) => update({ voicing })}
              />
            </>
          )}
          {mode === 'transcribe' && (
            <>
              <label>Sound while writing</label>
              <Segmented
                options={[
                  { id: 'on', label: 'On' },
                  { id: 'off', label: 'Off (by ear only)' },
                ]}
                value={settings.inputSound ? 'on' : 'off'}
                onChange={(v) => update({ inputSound: v === 'on' })}
              />
            </>
          )}
          {topic.isChord && settings.inversions && mode === 'identify' && (
            <>
              <label>Identify</label>
              <Segmented
                options={[
                  { id: 'quality', label: 'Quality' },
                  { id: 'inversion', label: 'Inversion' },
                  { id: 'both', label: 'Both' },
                ]}
                value={settings.identify}
                onChange={(identify) => update({ identify })}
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
          <p class="prompt">{promptText(topic, settings, target, q)}</p>

          <div class="row wrap center">
            {mode === 'sing' ? (
              <button class="btn" onClick={() => piano.play([q.reference], 'melodic')}>
                ▶ Starting note
              </button>
            ) : (
              (mode !== 'spell' || phase === 'answered') && (
                <button class="btn" onClick={() => piano.play(q.midis, q.style)}>
                  ▶ {mode === 'spell' ? 'Hear it' : 'Replay'}
                </button>
              )
            )}
            {mode === 'transcribe' && (
              <button class="btn" onClick={() => piano.tap(q.reference)}>
                ▶ Given note
              </button>
            )}
          </div>

          {mode === 'identify' && target !== 'inversion' && (
            <div class="answers">
              {pool.map((item) => (
                <button
                  key={item.id}
                  class={`btn answer ${answerState(item.id === q.item.id, item.id === pickedItem)}`}
                  onClick={() => chooseItem(item)}
                >
                  <span class="answer-short">{item.short}</span>
                  <span class="answer-name">{item.name}</span>
                </button>
              ))}
            </div>
          )}
          {mode === 'identify' && target !== 'quality' && (
            <div class="answers inversions">
              {INVERSION_NAMES.slice(0, inversionCount).map((name, inv) => (
                <button
                  key={inv}
                  class={`btn answer ${answerState(inv === q.inversion, inv === pickedInv)}`}
                  onClick={() => chooseInversion(inv)}
                >
                  <span class="answer-short">{name}</span>
                  <span class="answer-name">{FIGURED_BASS[inversionCount][inv]}</span>
                </button>
              ))}
            </div>
          )}

          {writes &&
            (settings.input === 'staff' ? (
              <StaffAnswer key={qid} q={q} isChord={topic.isChord} sound={inputSound} answered={phase === 'answered'} onSubmit={submitWritten} />
            ) : (
              <KeyboardAnswer key={qid} q={q} isChord={topic.isChord} sound={inputSound} answered={phase === 'answered'} onSubmit={submitWritten} />
            ))}

          {!writes && phase === 'answered' && <AnswerKeyboard q={q} />}

          {phase === 'answered' && (
            <div class={`result ${mode === 'sing' ? '' : correct ? 'good' : 'bad'}`}>
              <strong>{mode === 'sing' ? 'Answer' : correct ? 'Correct!' : 'Not quite.'}</strong> {answerText(topic.isChord, q)}
              {mode === 'identify' && target !== 'quality' && SYMMETRIC.has(q.item.id) && (
                <div class="muted small">{q.item.name} chords sound the same in every inversion, so any inversion counts.</div>
              )}
              {mode === 'identify' && !correct && <div class="muted small">Tap any answer to hear it and compare.</div>}
            </div>
          )}

          <div class="row wrap center actions">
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
              <button class="btn primary" onClick={() => next()}>
                Next ›
              </button>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
