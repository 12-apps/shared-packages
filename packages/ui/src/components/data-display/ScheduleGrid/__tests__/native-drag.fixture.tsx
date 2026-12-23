import { act, fireEvent } from '@testing-library/react';
import { vi } from 'vitest';

import { at, BASE } from './native-grid.native';
import { touch } from '../../../../platform/__tests__/touch.fixture';
import { LONG_PRESS_MS } from '../../../../platform/long-press-drag.native';
import type { ScheduleGridCell, ScheduleGridProps } from '../ScheduleGrid.types.native';

/** One block that moves and copies, and a week with an open, a blocked, a closed and a taken day around it. */
export const SHIFT = { id: 's1', label: '08:00–14:00', tone: 'plan', movable: true, copyable: true } as const;
const WEEK_OF: Record<string, ScheduleGridCell> = {
  'ana:1': { blocks: [SHIFT] },
  'ana:3': { blocks: [], blocked: true },
  'ana:4': { blocks: [], closed: true },
  'bia:2': { blocks: [{ id: 'b1', label: '09:00–12:00', tone: 'plan' }] },
};

/** A host that keeps what is reported to it and changes nothing by itself. */
export function host() {
  const on = { onCreate: vi.fn(), onCopy: vi.fn(), onMove: vi.fn(), onBlockClick: vi.fn() };
  const props: Partial<ScheduleGridProps> = {
    ...on,
    groups: [{ rows: [{ id: 'ana', label: 'Ana Lima' }, { id: 'bia', label: 'Bia Souza' }] }],
    cell: (rowId, day) => WEEK_OF[`${rowId}:${day}`] ?? { blocks: [] },
    totalLabel: undefined,
    createPreview: () => '11:00–19:00',
    'aria-label': BASE['aria-label'],
  };
  return { on, props };
}

/** The names' width and the gap at 1280, one day with its gap, and the lines of the two people. */
const DAYS_FROM = 206;
const STEP = 100;
const LINES = { ana: 100, bia: 170 };
const LINE_HEIGHT = 60;

/** The middle of one cell, as a finger on it would report. */
export const middleOf = (rowId: keyof typeof LINES, day: number): readonly [number, number] => [
  DAYS_FROM + day * STEP + 40,
  LINES[rowId] + LINE_HEIGHT / 2,
];

/** jsdom lays nothing out: each person's line of days stands where a browser would put it. */
export function standRows(): void {
  const box = (left: number, top: number, width: number, height: number) =>
    ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function where(this: Element) {
    const row = /^sg-row-(ana|bia)$/.exec(this.getAttribute('data-testid') ?? '')?.[1];
    if (row !== 'ana' && row !== 'bia') return box(0, 0, 1280, 400);
    return box(DAYS_FROM, LINES[row], 7 * STEP - 6, LINE_HEIGHT);
  });
}

/** What a finger or a mouse lands on in a cell: its block, its "+", or the cell. */
export const targetIn = (rowId: string, day: number): Element => {
  const cell = at(`cell-${rowId}-${day}`);
  return cell.querySelector('[data-sg-focus]') ?? cell;
};

export type Place = readonly [rowId: 'ana' | 'bia', day: number];

/** A finger that rests on `from` until it holds, then goes over `through` without lifting. */
export function holdAndMove(from: Place, through: readonly Place[], on: Element = targetIn(...from)): void {
  touch(on, 'touchstart', middleOf(...from), 1000);
  act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
  through.forEach((place, index) => touch(on, 'touchmove', middleOf(...place), 1500 + index * 50));
}

/** The finger lifts over `last`, from the element it landed on. */
export function liftFrom(on: Element, last: Place): void {
  touch(on, 'touchend', middleOf(...last), 2500);
}

/** jsdom has no PointerEvent: without one, `pointerType` never reaches the handler. */
class Pointer extends MouseEvent {
  readonly pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerType = init.pointerType ?? 'mouse';
  }
}
export const givePointers = (): void => void vi.stubGlobal('PointerEvent', Pointer);

/** For `afterEach`: no test leaves a finger on the screen for the next one. */
export function liftAll(): void {
  // The same finger again: it takes the place of one still down, and one already up has something to lift.
  touch(document.body, 'touchstart', [0, 0], 9000);
  touch(document.body, 'touchend', [0, 0], 9001);
}

/** A mouse pressed on `from` and moved over `through`, the button still down. */
export function pressAndMove(from: Element, through: readonly Element[], pointerType = 'mouse'): void {
  fireEvent.pointerDown(from, { button: 0, buttons: 1, pointerType });
  for (const cell of through) fireEvent.pointerMove(cell, { buttons: 1, pointerType });
}
