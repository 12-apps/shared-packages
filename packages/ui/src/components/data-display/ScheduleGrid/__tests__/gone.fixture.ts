import type { ScheduleGridCell, ScheduleGridProps } from '../ScheduleGrid.types';

/** One person in each of two groups: a drag can lose its own, or the one it is over. */
const KITCHEN = { title: 'Cozinha', rows: [{ id: 'ana', label: 'Ana Lima' }] };
const FLOOR = { title: 'Salão', rows: [{ id: 'bia', label: 'Bia Souza' }] };
const shift = (label: string) => (rowId: string, day: number): ScheduleGridCell =>
  rowId === 'ana' && day === 1 ? { blocks: [{ id: 's1', label, tone: 'plan', movable: true, copyable: true }] } : { blocks: [] };

export const LIVE_WEEK = { groups: [KITCHEN, FLOOR], cell: shift('08:00–14:00') };
export const NEW_HOURS = { cell: shift('09:00–15:00') };

/** The week cut to its first `days`, by a host that looks its cells up in a table: a day it no longer has throws. */
export const firstDays = (days: number): Required<Pick<ScheduleGridProps, 'cell' | 'columns'>> => ({
  columns: ['Seg', 'Ter', 'Qua', 'Qui'].slice(0, days).map((label) => ({ label })),
  cell: (rowId, day) => {
    if (day >= days) throw new Error(`the week has no day ${day}`);
    return LIVE_WEEK.cell(rowId, day);
  },
});

/** Each drag: what the pointer is pressed on, the open cell it is carried to, and what the host hears of it. */
export const DRAGS = [
  ['create', 'cell-ana-2', ['ana', 3], { onCreate: [['ana', [2, 3]]] }],
  ['copy', 'grip-r-s1', ['ana', 2], { onCopy: [['s1', [2]]] }],
  ['move', 'block-s1', ['bia', 3], { onMove: [['s1', 'bia', 3]] }],
] as const;
export type Drag = (typeof DRAGS)[number];

const LOSSES: readonly (readonly [what: string, next: Pick<Partial<ScheduleGridProps>, 'cell' | 'columns' | 'groups' | 'error'>, not?: Drag[0][]])[] = [
  ['its block', { cell: () => ({ blocks: [] }) }, ['create']],
  ['its row', { groups: [{ ...KITCHEN, rows: [] }, FLOOR] }],
  ['its group', { groups: [FLOOR] }],
  ['the row it is over', { groups: [KITCHEN] }, ['create', 'copy']],
  ['its day', firstDays(1)],
  ['the day it is over', firstDays(2), ['create']],
  ['the last day, which it is over', firstDays(3), ['copy']],
  ['every day', firstDays(0)],
  ['every row', { groups: [] }],
  ['the week, to an error', { error: 'Sem conexão' }],
];

/** Every drag with everything it can lose while it runs. */
export const LOST = LOSSES.flatMap(([what, next, not]) => DRAGS.filter(([name]) => !not?.includes(name)).map((drag) => [drag[0], what, drag, next] as const));

/** What the host heard, by the name of each callback that was called. */
export const heardOf = (on: Record<string, { mock: { calls: unknown[][] } }>): object =>
  Object.fromEntries(Object.entries(on).flatMap(([name, { mock }]) => (mock.calls.length > 0 ? [[name, mock.calls]] : [])));
