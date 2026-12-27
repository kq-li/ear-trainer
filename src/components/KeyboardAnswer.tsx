import { useState } from 'preact/hooks';
import { piano } from '../audio';
import { mod, noteName } from '../theory';
import type { Question } from '../topics';
import { Keyboard, type KeyMark } from './Keyboard';

interface Props {
  q: Question;
  isChord: boolean;
  answered: boolean;
  /** Sound notes as they are entered. */
  sound: boolean;
  onSubmit: (ok: boolean) => void;
}

/** Keyboard range: wide enough for the answer, based only on the given note so it doesn't give the answer away. */
export function keyboardRange(q: Question): [number, number] {
  const low = q.direction === 'desc' ? 12 * Math.floor((q.reference - 12) / 12) : 12 * Math.floor(Math.min(...q.midis) / 12);
  const high = Math.max(low + 24, 12 * Math.ceil((Math.max(...q.midis) + 1) / 12));
  return [low, high];
}

/** Read-only keyboard showing a question's notes. */
export function AnswerKeyboard({ q }: { q: Question }) {
  const marks = new Map<number, KeyMark>(q.midis.map((m) => [m, m === q.reference ? 'root' : 'highlight']));
  const labels = new Map(q.midis.map((m) => [m, noteName(q.spelled.get(m)!)]));
  const [low, high] = keyboardRange(q);
  return <Keyboard low={low} high={high} marks={marks} labels={labels} focus={q.reference} onTap={(m) => piano.tap(m)} />;
}

/** Answer by tapping keys. The given note is fixed; chords are checked by pitch class above the bass. */
export function KeyboardAnswer({ q, isChord, sound, answered, onSubmit }: Props) {
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const tap = (midi: number) => {
    if (sound || answered) void piano.tap(midi);
    if (answered || midi === q.reference) return;
    const s = new Set(selected);
    if (s.has(midi)) s.delete(midi);
    else s.add(midi);
    setSelected(s);
  };

  const check = () => {
    if (isChord) {
      const want = new Set(q.midis.map((m) => mod(m, 12)));
      const got = new Set([q.reference, ...selected].map((m) => mod(m, 12)));
      const aboveBass = [...selected].every((m) => m > q.reference);
      onSubmit(aboveBass && want.size === got.size && [...want].every((p) => got.has(p)));
    } else {
      const target = q.midis.find((m) => m !== q.reference)!;
      onSubmit(selected.size === 1 && selected.has(target));
    }
  };

  const marks = new Map<number, KeyMark>();
  const labels = new Map<number, string>();
  if (!answered) {
    selected.forEach((m) => marks.set(m, 'selected'));
  } else {
    const answerByPc = new Map(q.midis.map((m) => [mod(m, 12), m]));
    const matches = (s: number, m: number) => (isChord ? mod(s, 12) === mod(m, 12) && s > q.reference : s === m);
    for (const m of q.midis) {
      marks.set(m, [...selected].some((s) => matches(s, m)) ? 'correct' : 'missed');
      labels.set(m, noteName(q.spelled.get(m)!));
    }
    selected.forEach((s) => {
      const match = isChord ? answerByPc.get(mod(s, 12)) : q.midis.includes(s) ? s : undefined;
      if (match === undefined || !matches(s, match)) marks.set(s, 'wrong');
      else if (!marks.has(s)) {
        marks.set(s, 'correct');
        labels.set(s, noteName(q.spelled.get(match)!));
      }
    });
  }
  marks.set(q.reference, 'root');
  labels.set(q.reference, noteName(q.spelled.get(q.reference)!));

  const [low, high] = keyboardRange(q);
  return (
    <>
      <Keyboard low={low} high={high} marks={marks} labels={labels} focus={q.reference} onTap={tap} />
      {!answered && (
        <div class="row wrap center actions">
          <button class="btn" onClick={() => onSubmit(false)}>
            Show answer
          </button>
          <button class="btn primary" onClick={check} disabled={!selected.size}>
            Check
          </button>
        </div>
      )}
    </>
  );
}
