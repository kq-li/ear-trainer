import { useState } from 'preact/hooks';
import { piano } from '../audio';
import { staffStep, stepToMidi } from '../theory';
import type { Question } from '../topics';
import { Staff, type StaffNote } from './Staff';

interface Props {
  q: Question;
  isChord: boolean;
  answered: boolean;
  /** Sound notes as they are entered. */
  sound: boolean;
  onSubmit: (ok: boolean) => void;
}

interface Written {
  step: number;
  acc: number;
}

const GIVEN = '#b5771c';
const CHOSEN = '#2f62d8';
const GOOD = '#23915f';
const BAD = '#cf3e3e';

const ACCIDENTALS: { acc: number; glyph: string; label: string }[] = [
  { acc: -2, glyph: '\uE264', label: 'Double flat' },
  { acc: -1, glyph: '\uE260', label: 'Flat' },
  { acc: 0, glyph: '\uE261', label: 'Natural' },
  { acc: 1, glyph: '\uE262', label: 'Sharp' },
  { acc: 2, glyph: '\uE263', label: 'Double sharp' },
];

const nameKey = (step: number, acc: number) => `${((step % 7) + 7) % 7}:${acc}`;

/**
 * Answer by writing notes on a grand staff. Unlike the keyboard, spelling counts:
 * a minor 6th above E is C, not B♯.
 */
export function StaffAnswer({ q, isChord, sound, answered, onSubmit }: Props) {
  const [written, setWritten] = useState<Written[]>([]);
  const [sel, setSel] = useState<number | null>(null);

  const given = { step: staffStep(q.spelled.get(q.reference)!, q.reference), acc: q.spelled.get(q.reference)!.acc };
  const answer = q.midis
    .filter((m) => m !== q.reference)
    .map((m) => ({ step: staffStep(q.spelled.get(m)!, m), acc: q.spelled.get(m)!.acc }));
  const answerKeys = new Set(answer.map((a) => nameKey(a.step, a.acc)));

  const play = (w: Written) => void piano.tap(stepToMidi(w.step, w.acc));

  const update = (next: Written[], selected: number | null) => {
    setWritten(next);
    setSel(selected);
    if (selected !== null && sound) play(next[selected]);
  };

  const tapStep = (step: number) => {
    if (answered || step === given.step) return;
    if (!isChord) return update([{ step, acc: 0 }], 0);
    const idx = written.findIndex((w) => w.step === step);
    if (idx < 0) return update([...written, { step, acc: 0 }], written.length);
    if (idx === sel) {
      setWritten(written.filter((_, i) => i !== idx));
      setSel(null);
    } else update(written, idx);
  };

  const setAcc = (acc: number) => {
    if (sel === null) return;
    update(written.map((w, i) => (i === sel ? { ...w, acc } : w)), sel);
  };

  const move = (delta: number) => {
    if (sel === null) return;
    const step = written[sel].step + delta;
    if (step === given.step || written.some((w) => w.step === step)) return;
    update(written.map((w, i) => (i === sel ? { ...w, step } : w)), sel);
  };

  const isRight = (w: Written) =>
    isChord ? w.step > given.step && answerKeys.has(nameKey(w.step, w.acc)) : w.step === answer[0].step && w.acc === answer[0].acc;

  const check = () => {
    const keys = new Set(written.map((w) => nameKey(w.step, w.acc)));
    const ok = isChord
      ? written.every(isRight) && keys.size === answerKeys.size && [...answerKeys].every((k) => keys.has(k))
      : written.length === 1 && isRight(written[0]);
    onSubmit(ok);
  };

  // Intervals: given note, then yours (then the answer). Chords: yours stacked on the bass (then the answer).
  const yourCol = isChord ? 0 : 1;
  const answerCol = yourCol + 1;
  const notes: StaffNote[] = [
    { ...given, column: 0, color: GIVEN },
    ...written.map((w, i) => ({
      ...w,
      column: yourCol,
      color: answered ? (isRight(w) ? GOOD : BAD) : CHOSEN,
      selected: !answered && i === sel,
    })),
  ];
  if (answered) {
    if (isChord) notes.push({ ...given, column: answerCol, color: GIVEN });
    notes.push(...answer.map((a) => ({ ...a, column: answerCol, color: GOOD })));
  }
  const columns = answered ? answerCol + 1 : yourCol + 1;
  const labels = answered ? (isChord ? ['you', 'answer'] : ['', 'you', 'answer']) : undefined;

  return (
    <>
      <div class="staff-wrap">
        <Staff notes={notes} columns={Math.max(columns, isChord ? 2 : 3)} columnLabels={labels} onTapStep={answered ? undefined : tapStep} />
      </div>
      {!answered && (
        <>
          <div class="staff-tools">
            {ACCIDENTALS.map((a) => (
              <button
                key={a.acc}
                class={`btn tool smufl${sel !== null && written[sel]?.acc === a.acc ? ' on' : ''}`}
                aria-label={a.label}
                disabled={sel === null}
                onClick={() => setAcc(a.acc)}
              >
                {a.glyph}
              </button>
            ))}
            <button class="btn tool" aria-label="Move up" disabled={sel === null} onClick={() => move(1)}>
              ▲
            </button>
            <button class="btn tool" aria-label="Move down" disabled={sel === null} onClick={() => move(-1)}>
              ▼
            </button>
          </div>
          <p class="muted small center-text">
            {isChord ? 'Tap to add a note. Tap a note to select it; tap again to remove it.' : 'Tap the staff to place the note.'}
          </p>
          <div class="row wrap center actions">
            <button class="btn" onClick={() => onSubmit(false)}>
              Show answer
            </button>
            <button class="btn primary" onClick={check} disabled={!written.length}>
              Check
            </button>
          </div>
        </>
      )}
    </>
  );
}
