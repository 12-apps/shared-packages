import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DayRuler } from './DayRuler.native';
import type { DayRulerProps } from './DayRuler.types.native';
import { DAY_RULER_LABELS } from './day-ruler-words.native';
import { Hand } from '../../../__tests__/finger';
import { LONG_PRESS_MS } from '../../../platform/long-press-drag.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { givePointers } from '../ScheduleGrid/__tests__/native-drag.fixture';
import { windowOf } from '../ScheduleGrid/__tests__/native-grid.native';

let hand: Hand;

const at = (suffix: string): HTMLElement => screen.getByTestId(`dr-${suffix}`);
/** The track starts at 0 and gives an hour 50 px, from 06:00. */
const x = (hour: number): number => (hour - 6) * 50;

/** Each drag the ruler has: what a finger holds, and at which hour. */
const DRAGS: readonly (readonly [name: string, on: () => Element, hour: number])[] = [
  ['create', () => at('track-bia'), 10],
  ['move', () => at('block-p1'), 10],
  // The layer round the mouse's handle, which is what a finger lands on.
  ['resize', () => at('handle-r-p1').parentElement as Element, 14],
];

/** A ruler a finger may drag on, and how to see that a drag left nothing behind. */
function day() {
  const on = { onCreate: vi.fn(), onMove: vi.fn(), onResize: vi.fn(), onBlockClick: vi.fn() };
  const props: DayRulerProps = {
    ...on,
    rows: [
      { id: 'ana', label: 'Ana', blocks: [{ id: 'p1', start: 8, end: 14, label: '08:00–14:00', tone: 'plan', movable: true, resizable: true }] },
      { id: 'bia', label: 'Bia', blocks: [] },
    ],
    labels: DAY_RULER_LABELS['pt-BR'],
    'aria-label': 'Day',
    dataTestId: 'dr',
    touchDrag: 'always',
  };
  render(
    <UiProvider theme={{ mode: 'light' }}>
      <DayRuler {...props} />
    </UiProvider>,
  );
  const rows = (): string => at('row-ana').outerHTML + at('row-bia').outerHTML;
  const before = rows();
  return {
    expectDrawn: () => expect(rows()).not.toBe(before),
    expectNoTrace: () => expect(rows()).toBe(before),
    expectNothingSaid: () => {
      for (const report of Object.values(on)) expect(report).not.toHaveBeenCalled();
    },
  };
}

/** A finger that rests on `on` until it holds. */
function hold(on: Element, hour: number): void {
  hand.down(0, on, x(hour), 20);
  act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
}

/** The finger lifts, and the browser sends its click unless the lift was refused. */
function liftAndClick(on: Element): void {
  const heard = vi.fn((event: Event) => event.defaultPrevented);
  document.addEventListener('touchend', heard, { once: true });
  hand.up(0);
  if (heard.mock.results[0]?.value === false) fireEvent.click(on);
}

describe('DayRuler (native) drags that are abandoned', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    windowOf(1280);
    givePointers();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0, x: 0, width: 1000, right: 1000, top: 0, y: 0, height: 40, bottom: 40,
    } as DOMRect);
    hand = new Hand();
  });
  afterEach(() => {
    hand.lift();
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(DRAGS)('a finger’s %s ends with nothing reported when a second finger lands', (_name, on, hour) => {
    const { expectDrawn, expectNoTrace, expectNothingSaid } = day();
    hold(on(), hour);
    hand.move(0, x(hour + 2), 20);
    expectDrawn();
    hand.down(1, at('track-ana'), x(20), 20);
    expectNoTrace();
    hand.up(1);
    hand.up(0);
    expectNothingSaid();
    expectNoTrace();
  });

  it.each(DRAGS)('a finger’s %s ends with nothing reported, and no click, when a second finger lands off the ruler', (_name, on, hour) => {
    const { expectNoTrace, expectNothingSaid } = day();
    const held = on();
    hold(held, hour);
    hand.down(1, document.body, x(20), 900);
    hand.up(1);
    liftAndClick(held);
    expectNothingSaid();
    expectNoTrace();
  });

  it.each(DRAGS)('Escape before a held finger moves its %s leaves no click for the lift', (_name, on, hour) => {
    const { expectNoTrace, expectNothingSaid } = day();
    const held = on();
    hold(held, hour);
    fireEvent.keyDown(window, { key: 'Escape' });
    liftAndClick(held);
    expectNothingSaid();
    expectNoTrace();
  });
});
