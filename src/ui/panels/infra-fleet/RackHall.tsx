/**
 * The rack hall, Infra's hero (GDD §3.3, mockup C): every block of cards in
 * its rack, coloured by the Split slice it works for, hatched where it has no
 * work, dashed where it is still on order. A legend in text repeats every
 * count, so nothing relies on colour alone.
 */
import { SPLIT_SLICES } from '#engine/core/types.ts';
import { layout } from '#ui/app/ui-state.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import css from './fleet.module.css';
import { decodeUnit, encodeUnit, hallUnits, RACK_UNITS, RACKS_PER_ROW, type Unit } from './racks.ts';

const PAD = 14;
const SLOT = 38;
const RACK_W = SLOT * 0.72;
const UNIT_H = 9;
const RACK_H = RACK_UNITS * UNIT_H + 6;
const ROW_H = RACK_H + 22;
const HALL_ROWS = 2;

/** [perUnit, ...unit codes] for the current fleet and Split. */
function useHall(maxUnits: number): { perUnit: number; units: Unit[] } {
  const flat = useView(
    (g) => {
      const hw = g.content.byId.hardware;
      const short = (id: string): string => hw.get(id)?.short ?? id;
      const alloc = { train: 0, serve: 0, research: 0, safety: 0 };
      const used = { ...alloc };
      for (const s of SPLIT_SLICES) {
        alloc[s] = Math.max(0, g.stat(`split.alloc.${s}`) || 0);
        used[s] = Math.max(0, g.stat(`split.used.${s}`) || 0);
      }
      const hall = hallUnits(
        {
          lots: g.state.fleet.lots.map((l) => [short(l.gen), l.count]),
          pending: g.state.fleet.pending.map((o) => [short(o.gen), o.count]),
          alloc,
          used,
        },
        maxUnits,
      );
      return [String(hall.perUnit), ...hall.units.map(encodeUnit)];
    },
    [maxUnits],
    shallowEq,
  ).value;
  return { perUnit: Number(flat[0] ?? 1), units: flat.slice(1).map(decodeUnit) };
}

const SLICE_CLASS: Record<Unit['slice'], string> = { train: 'train', serve: 'serve', research: 'research', safety: 'safety', pending: 'pending' };

function summary(units: Unit[], perUnit: number, names: Map<string, string>): { key: string; text: string }[] {
  const out: { key: string; text: string }[] = [];
  for (const s of [...SPLIT_SLICES, 'pending'] as const) {
    const mine = units.filter((u) => u.slice === s);
    if (mine.length === 0) continue;
    const idle = mine.filter((u) => u.idle).length;
    const label = s === 'pending' ? 'On order' : (names.get(s) ?? s);
    out.push({ key: s, text: `${label} ${mine.length}${idle > 0 ? `, ${idle} idle` : ''}` });
  }
  if (perUnit > 1) out.push({ key: 'scale', text: `1 block = ${fmt.num(perUnit)} cards` });
  return out;
}

export function RackHall() {
  // Phones get half as many racks per row; both layouts keep a fixed two-row hall so buying cards never shifts rows below.
  const cols = layout.value === 'mobile' ? RACKS_PER_ROW / 2 : RACKS_PER_ROW;
  const rows = HALL_ROWS;
  const { perUnit, units } = useHall(cols * rows * RACK_UNITS);
  const names = new Map(game().content.split.map((d) => [d.id as string, d.name]));
  const W = 2 * PAD + cols * SLOT;
  const H = rows * ROW_H + 10;
  const racksUsed = Math.ceil(units.length / RACK_UNITS);
  const legend = summary(units, perUnit, names);
  const label = `Rack hall: ${legend.map((l) => l.text).join('; ') || 'empty'}.`;

  const racks = [];
  for (let r = 0; r < rows * cols; r++) {
    const row = Math.floor(r / cols);
    const x = PAD + (r % cols) * SLOT + (SLOT - RACK_W) / 2;
    const y = 8 + row * ROW_H;
    if (r >= racksUsed) {
      racks.push(<rect key={`e${r}`} class={css['slot']} x={x} y={y} width={RACK_W} height={RACK_H} rx={1} />);
      continue;
    }
    const cells = units.slice(r * RACK_UNITS, (r + 1) * RACK_UNITS);
    const first = cells[0];
    // Label a rack when its first block starts a new generation (or a new row).
    const prevGen = r % cols > 0 ? units[(r - 1) * RACK_UNITS]?.gen : undefined;
    racks.push(
      <g key={`r${r}`}>
        {first && first.slice !== 'pending' && <rect class={css['rack']} x={x} y={y} width={RACK_W} height={RACK_H} rx={1} />}
        {cells.map((u, k) => {
          // Fill racks bottom-up, like a real hall.
          const uy = y + RACK_H - 3 - (k + 1) * UNIT_H;
          const cls = `${css['unit']} ${css[SLICE_CLASS[u.slice]] ?? ''} ${u.idle ? css['idle'] : ''}`;
          return <rect key={k} class={cls} x={x + 2} y={uy + 1} width={RACK_W - 4} height={UNIT_H - 2} />;
        })}
        {first && first.gen !== prevGen && (
          <text class={css['gen']} x={x + RACK_W / 2} y={y + RACK_H + 12} text-anchor="middle">
            {first.gen}
          </text>
        )}
      </g>,
    );
  }

  return (
    <figure class={css['hall']}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
        <defs>
          {SPLIT_SLICES.map((s) => (
            <pattern key={s} id={`rh-hatch-${s}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect class={css['hatchBg']} width="4" height="4" />
              <line class={css[`hatch-${s}`]} x1="0" y1="0" x2="0" y2="4" stroke-width="1.6" />
            </pattern>
          ))}
        </defs>
        <rect class={css['floor']} x={2} y={2} width={W - 4} height={H - 4} rx={3} />
        {racks}
      </svg>
      <figcaption class={css['legend']}>
        {legend.length === 0 ? (
          <span>No cards installed.</span>
        ) : (
          legend.map((l) => (
            <span key={l.key}>
              {l.key !== 'scale' && <i class={`${css['swatch']} ${css[SLICE_CLASS[l.key as Unit['slice']]] ?? ''}`} aria-hidden="true" />}
              {l.text}
            </span>
          ))
        )}
        <span>
          <i class={`${css['swatch']} ${css['idleKey']}`} aria-hidden="true" />
          hatched = no work
        </span>
      </figcaption>
    </figure>
  );
}
