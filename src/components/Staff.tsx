import { useRef } from 'preact/hooks';

// Grand staff drawn with SMuFL glyphs from the Bravura font. Units are staff spaces;
// the font size is 4 spaces (1 em), and each diatonic step is half a space.

export interface StaffNote {
  /** Diatonic step: C4 = 28 (see theory.staffStep). */
  step: number;
  acc: number;
  column: number;
  color?: string;
  selected?: boolean;
}

interface Props {
  notes: StaffNote[];
  columns: number;
  columnLabels?: string[];
  onTapStep?: (step: number) => void;
  /** Rendered width of one staff space in px; the staff otherwise scales to fit its container. */
  space?: number;
}

const TREBLE_LINES = [30, 32, 34, 36, 38];
const BASS_LINES = [18, 20, 22, 24, 26];
const NOTE_W = 1.688;
const GLYPH = { gClef: '\uE050', fClef: '\uE062', whole: '\uE0A2' };
const ACC_GLYPH: Record<number, string> = { [-2]: '\uE264', [-1]: '\uE260', 0: '\uE261', 1: '\uE262', 2: '\uE263' };
const ACC_W: Record<number, number> = { [-2]: 1.644, [-1]: 0.904, 0: 0.672, 1: 0.996, 2: 0.988 };
const ACC_COL_W = 1.3;
const COL_START = 4.2;
const COL_W = 6;
const INK = '#1d1d24';

/** Accidental columns for a chord, top note first, so stacked accidentals don't collide. */
function accidentalColumns(notes: StaffNote[]): Map<StaffNote, number> {
  const placed: { note: StaffNote; col: number }[] = [];
  for (const note of [...notes].sort((a, b) => b.step - a.step)) {
    if (!note.acc) continue;
    let col = 0;
    while (placed.some((p) => p.col === col && Math.abs(p.note.step - note.step) < 6)) col++;
    placed.push({ note, col });
  }
  return new Map(placed.map((p) => [p.note, p.col]));
}

/** Notes a 2nd above another note in the same column are shifted right, as in engraving. */
function displaced(notes: StaffNote[]): Set<StaffNote> {
  const out = new Set<StaffNote>();
  const sorted = [...notes].sort((a, b) => a.step - b.step);
  sorted.forEach((n, i) => {
    const below = sorted[i - 1];
    if (below && n.step - below.step === 1 && !out.has(below)) out.add(n);
  });
  return out;
}

function ledgerSteps(step: number): number[] {
  const steps: number[] = [];
  for (let s = 40; s <= step; s += 2) steps.push(s);
  for (let s = 16; s >= step; s -= 2) steps.push(s);
  if (step === 28) steps.push(28);
  return steps;
}

export function Staff({ notes, columns, columnLabels, onTapStep, space }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const steps = notes.map((n) => n.step);
  const top = Math.max(41.5, ...steps.map((s) => s + 2.5));
  const bottom = Math.min(17, ...steps.map((s) => s - 2.5));
  const labelH = columnLabels ? 1.8 : 0;
  const y = (step: number) => (top - step) / 2;
  const width = COL_START + columns * COL_W + 0.6;
  const height = (top - bottom) / 2 + labelH;

  const tap = (e: PointerEvent) => {
    if (!onTapStep || !svg.current) return;
    e.preventDefault();
    const pt = svg.current.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.current.getScreenCTM()!.inverse());
    const step = Math.round(top - p.y * 2);
    onTapStep(Math.max(Math.ceil(bottom), Math.min(Math.floor(top), step)));
  };

  const byColumn = Array.from({ length: columns }, (_, c) => notes.filter((n) => n.column === c));

  return (
    <svg
      ref={svg}
      class={`staff${onTapStep ? ' tappable' : ''}`}
      viewBox={`0 0 ${width} ${height}`}
      style={space ? { width: `${width * space}px`, height: `${height * space}px` } : undefined}
      onPointerDown={tap}
      role="img"
      aria-label="Grand staff"
    >
      {[...TREBLE_LINES, ...BASS_LINES].map((s) => (
        <line key={s} x1={0.3} x2={width - 0.3} y1={y(s)} y2={y(s)} stroke={INK} stroke-width={0.13} />
      ))}
      <line x1={0.3} x2={0.3} y1={y(38)} y2={y(18)} stroke={INK} stroke-width={0.16} />
      <text class="smufl" x={0.9} y={y(32)} font-size={4} fill={INK}>
        {GLYPH.gClef}
      </text>
      <text class="smufl" x={0.9} y={y(24)} font-size={4} fill={INK}>
        {GLYPH.fClef}
      </text>

      {byColumn.map((col, c) => {
        const accCols = accidentalColumns(col);
        const shifted = displaced(col);
        const noteX = COL_START + c * COL_W + 2 * ACC_COL_W + 0.2;
        return (
          <g key={c}>
            {col.map((n, i) => {
              const x = noteX + (shifted.has(n) ? NOTE_W : 0);
              const color = n.color ?? INK;
              const accCol = accCols.get(n);
              return (
                <g key={i}>
                  {ledgerSteps(n.step).map((s) => (
                    <line key={s} x1={x - 0.4} x2={x + NOTE_W + 0.4} y1={y(s)} y2={y(s)} stroke={INK} stroke-width={0.16} />
                  ))}
                  {n.selected && <rect x={x - 0.35} y={y(n.step) - 0.85} width={NOTE_W + 0.7} height={1.7} rx={0.5} class="staff-selected" />}
                  <text class="smufl" x={x} y={y(n.step)} font-size={4} fill={color}>
                    {GLYPH.whole}
                  </text>
                  {accCol !== undefined && (
                    <text class="smufl" x={noteX - 0.25 - ACC_W[n.acc] - accCol * ACC_COL_W} y={y(n.step)} font-size={4} fill={color}>
                      {ACC_GLYPH[n.acc]}
                    </text>
                  )}
                </g>
              );
            })}
            {columnLabels?.[c] && (
              <text class="staff-label" x={noteX + NOTE_W / 2} y={height - 0.4} font-size={1.1} text-anchor="middle">
                {columnLabels[c]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
