import { useEffect, useRef } from 'preact/hooks';
import { isBlackKey, mod } from '../theory';

export type KeyMark = 'root' | 'selected' | 'correct' | 'wrong' | 'missed' | 'highlight';

interface Props {
  /** Lowest MIDI note shown; should be a C. */
  low: number;
  /** Highest MIDI note shown. */
  high: number;
  marks?: Map<number, KeyMark>;
  labels?: Map<number, string>;
  onTap?: (midi: number) => void;
  /** MIDI note to scroll into view when the range changes. */
  focus?: number;
  compact?: boolean;
}

// Black key horizontal position, as a fraction of white-key width, after its preceding white key.
const BLACK_OFFSET: Record<number, number> = { 1: 0.62, 3: 0.78, 6: 0.6, 8: 0.7, 10: 0.8 };

export function Keyboard({ low, high, marks, labels, onTap, focus, compact }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const whites: number[] = [];
  const blacks: { midi: number; whiteIndex: number }[] = [];
  for (let m = low; m <= high; m++) {
    if (isBlackKey(m)) blacks.push({ midi: m, whiteIndex: whites.length - 1 });
    else whites.push(m);
  }

  useEffect(() => {
    const el = scroller.current;
    if (!el || focus === undefined) return;
    const key = el.querySelector<HTMLElement>(`[data-midi="${focus}"]`);
    if (key) el.scrollLeft = key.offsetLeft - el.clientWidth / 2 + key.offsetWidth / 2;
  }, [low, high, focus]);

  const cls = (m: number, base: string) => {
    const mark = marks?.get(m);
    return `${base}${mark ? ` mark-${mark}` : ''}${onTap ? ' tappable' : ''}`;
  };

  const down = (m: number) => (e: Event) => {
    e.preventDefault();
    onTap?.(m);
  };

  return (
    <div class={`keyboard-scroll${compact ? ' compact' : ''}`} ref={scroller}>
      <div class="keyboard" style={{ '--whites': whites.length }}>
        {whites.map((m) => (
          <div key={m} data-midi={m} class={cls(m, 'key white')} onPointerDown={down(m)}>
            <span class="key-label">{labels?.get(m) ?? (mod(m, 12) === 0 ? `C${m / 12 - 1}` : '')}</span>
          </div>
        ))}
        {blacks.map(({ midi, whiteIndex }) => (
          <div
            key={midi}
            data-midi={midi}
            class={cls(midi, 'key black')}
            style={{ left: `calc(var(--white-w) * ${whiteIndex + BLACK_OFFSET[mod(midi, 12)]})` }}
            onPointerDown={down(midi)}
          >
            <span class="key-label">{labels?.get(midi) ?? ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
