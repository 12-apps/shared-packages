import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { host, middleOf, SHIFT, standRows, targetIn } from './__tests__/native-drag.fixture';
import { at, draw, LayoutObserver, windowOf } from './__tests__/native-grid.native';
import { Hand } from '../../../__tests__/finger';
import { LONG_PRESS_MS } from '../../../platform/long-press-drag.native';
import type { ScheduleGridCell, ScheduleGridProps } from './ScheduleGrid.types.native';

type Point = readonly [x: number, y: number];
type Cells = Record<string, ScheduleGridCell>;

const NEW = { id: 'new', label: '09:00–10:00', tone: 'plan' } as const;
const SECOND = { ...SHIFT, id: 's2', label: '18:00–22:00' } as const;

/** Bia has two shifts on her first day; the rest of the week is open. */
const WEEK: Cells = { 'bia:0': { blocks: [SHIFT, SECOND] } };
const cellsOf = (cells: Cells) => (rowId: string, day: number): ScheduleGridCell => cells[`${rowId}:${day}`] ?? { blocks: [] };

const [PLUS_X, PLUS_Y] = middleOf('ana', 0);
/** On the first of Bia's two shifts: her line starts at 170. */
const BLOCK: Point = [PLUS_X, 182];

const HELD = {
  '"+"': { on: () => targetIn('ana', 0), from: [PLUS_X, PLUS_Y] as Point, report: ['onCreate', 'ana', [0]] },
  block: { on: () => at('block-s1'), from: BLOCK, report: ['onBlockClick', 's1'] },
} as const;
type Name = keyof typeof HELD;
const NAMES = Object.keys(HELD) as Name[];

let hand: Hand;

function week() {
  const { on, props } = host();
  const own: Partial<ScheduleGridProps> = { ...props, touchDrag: 'always', cell: cellsOf(WEEK) };
  const { again } = draw(own);
  return {
    change: (next: Partial<ScheduleGridProps>) => again({ ...own, ...next }),
    /** Every report the host got, in the order of the four callbacks. */
    said: () => Object.entries(on).flatMap(([name, spy]) => spy.mock.calls.map((args: unknown[]) => [name, ...args])),
  };
}

/** A finger rests at `from`, on `thing`, until it is held. */
function rest(thing: Element, from: Point): void {
  hand.down(0, thing, ...from);
  act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
}
const hold = (name: Name): void => rest(HELD[name].on(), HELD[name].from);

/** The held finger goes over each place, and lifts at the last. */
function slideAndLift(...through: Point[]): void {
  through.forEach((place) => hand.move(0, ...place));
  hand.up(0);
}

/** The finger lifts, and the browser clicks what is under it now unless the lift was refused. */
function lift(landedOn: Element, under: () => Element): void {
  const lifts: Event[] = [];
  landedOn.addEventListener('touchend', (event) => void lifts.push(event), { once: true });
  hand.up(0);
  if (lifts.every((event) => !event.defaultPrevented)) fireEvent.click(under());
}

describe('ScheduleGrid (native) where a held finger lifts', () => {
  beforeEach(() => {
    hand = new Hand();
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    windowOf(1280);
    standRows();
  });
  afterEach(() => {
    hand.lift();
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const OUTSIDE: readonly (readonly [where: string, to: Point])[] = [
    ['the header', [PLUS_X, 20]],
    ['the names', [50, PLUS_Y]],
    ['the gap between two days', [303, PLUS_Y]],
    ['the gap between two people', [PLUS_X, 165]],
    ['the page below the grid', [PLUS_X, 500]],
    ['the page above the grid', [PLUS_X, -20]],
    ['a place outside the window', [-40, PLUS_Y]],
  ];

  describe.each(NAMES)('holding a %s', (name) => {
    it.each(OUTSIDE)('reports nothing over %s', (_where, to) => {
      const { said } = week();
      hold(name);
      slideAndLift(to);
      expect(said()).toEqual([]);
    });

    it('is a tap when the finger went outside and came back to it, as on the web', () => {
      const { said } = week();
      hold(name);
      slideAndLift([PLUS_X, 500], [HELD[name].from[0] + 10, HELD[name].from[1]]);
      expect(said()).toEqual([HELD[name].report]);
    });
  });

  it.each(NAMES)('reports a %s once on a device, where its press comes with the lift', (name) => {
    const { said } = week();
    hold(name);
    fireEvent.click(HELD[name].on());
    hand.up(0);
    expect(said()).toEqual([HELD[name].report]);
  });

  it('lets a browser select the text of a week with nothing to drag', () => {
    const { change } = week();
    const table = screen.getByRole('table');
    expect(getComputedStyle(table).userSelect).toBe('none');
    change({ readOnly: true });
    expect(getComputedStyle(table).userSelect).not.toBe('none');
  });

  it('creates nothing over another person’s same day', () => {
    const { said } = week();
    hold('"+"');
    slideAndLift(middleOf('bia', 0));
    expect(said()).toEqual([]);
  });

  it('opens neither block when one is held and the finger lifts on the other', () => {
    const { said } = week();
    hold('block');
    slideAndLift([PLUS_X, 214]);
    expect(said()).toEqual([]);
  });

  it('opens nothing when an edge is held and lifted with no drift', () => {
    const { said } = week();
    const grip = at('grip-r-s1');
    rest(grip, [295, 182]);
    lift(grip, () => grip);
    expect(said()).toEqual([]);
  });

  describe.each([
    ['with no drift', 0],
    ['after a drift of 10 px', 10],
  ])('on a cell that changed while it was held, %s', (_how, drift) => {
    /** Holds, drifts, lets the week change, and lifts where a browser finds `under`. */
    function holdThrough(name: Name, next: Partial<ScheduleGridProps>, under: () => Element) {
      const { change, said } = week();
      const landedOn = HELD[name].on();
      hold(name);
      if (drift > 0) hand.move(0, HELD[name].from[0] + drift, HELD[name].from[1]);
      change(next);
      lift(landedOn, under);
      return said();
    }

    it.each([
      ['has a block now', { blocks: [NEW] }],
      ['is blocked now', { blocks: [], blocked: true }],
      ['is closed now', { blocks: [], closed: true }],
    ])('creates nothing on a day that %s, and opens nothing', (_what, cell) => {
      expect(holdThrough('"+"', { cell: cellsOf({ ...WEEK, 'ana:0': cell }) }, () => targetIn('ana', 0))).toEqual([]);
    });

    it.each([
      ['is gone', {}],
      ['is on another day', { 'bia:4': { blocks: [SHIFT] } }],
    ])('opens nothing when the block %s, nor the one in its place', (_what, cells) => {
      expect(holdThrough('block', { cell: cellsOf({ 'bia:0': { blocks: [SECOND] }, ...cells }) }, () => at('block-s2'))).toEqual([]);
    });

    it('opens nothing when another block pushed it from under the finger', () => {
      expect(holdThrough('block', { cell: cellsOf({ 'bia:0': { blocks: [NEW, SHIFT] } }) }, () => at('block-new'))).toEqual([]);
    });

    it.each(NAMES)('still takes a %s for pressed when the change was elsewhere', (name) => {
      expect(holdThrough(name, { cell: cellsOf({ ...WEEK, 'ana:5': { blocks: [NEW] } }) }, HELD[name].on)).toEqual([HELD[name].report]);
    });

    it.each(NAMES)('reports nothing of a %s once the week is loading', (name) => {
      expect(holdThrough(name, { loading: true }, () => at(''))).toEqual([]);
    });

    it('creates nothing once the week is read-only, and still opens the block, as a mouse does', () => {
      expect(holdThrough('"+"', { readOnly: true }, () => at('cell-ana-0'))).toEqual([]);
      cleanup();
      expect(holdThrough('block', { readOnly: true }, HELD.block.on)).toEqual([HELD.block.report]);
    });
  });
});
