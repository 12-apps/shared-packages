import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Modal, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LONG_PRESS_MS } from './long-press-drag.native';
import { webKeyUp } from './web-keys';
import { Hand } from '../__tests__/finger';
import { DayRuler } from '../components/data-display/DayRuler/DayRuler.native';
import { DAY_RULER_LABELS } from '../components/data-display/DayRuler/day-ruler-words.native';
import { givePointers, host, middleOf, standRows, targetIn } from '../components/data-display/ScheduleGrid/__tests__/native-drag.fixture';
import { at, BASE, LayoutObserver, windowOf } from '../components/data-display/ScheduleGrid/__tests__/native-grid.native';
import { ScheduleGrid } from '../components/data-display/ScheduleGrid/ScheduleGrid.native';
import { UiProvider } from '../provider/UiProvider.native';

let hand: Hand;

type Point = readonly [x: number, y: number];

/** One screen that drags: what it draws and reports, what a drag starts on, where it draws, and the two points it goes between. */
interface Dragged {
  draw: () => { ui: React.JSX.Element; reports: readonly unknown[] };
  on: () => Element;
  area: () => Element;
  from: Point;
  to: Point;
}

const ruler: Dragged = {
  draw: () => {
    const onCreate = vi.fn();
    const rows = [{ id: 'bia', label: 'Bia', blocks: [] }];
    const ui = <DayRuler rows={rows} labels={DAY_RULER_LABELS['pt-BR']} aria-label="Day" dataTestId="dr" touchDrag="always" onCreate={onCreate} />;
    return { ui, reports: [onCreate] };
  },
  on: () => screen.getByTestId('dr-track-bia'),
  area: () => screen.getByTestId('dr-row-bia'),
  from: [200, 120],
  to: [400, 120],
};
const grid: Dragged = {
  draw: () => {
    const { on, props } = host();
    return { ui: <ScheduleGrid {...BASE} {...props} touchDrag="always" />, reports: Object.values(on) };
  },
  on: () => targetIn('bia', 3),
  area: () => at(''),
  from: middleOf('bia', 3),
  to: middleOf('bia', 5),
};

/** Starts a drag and leaves the finger, or the button, down; the answer lets go. */
const BY = {
  finger: (start: Element, { from, to }: Dragged): (() => void) => {
    hand.down(0, start, ...from);
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
    hand.move(0, ...to);
    return () => hand.up(0);
  },
  mouse: (start: Element, { from, to }: Dragged): (() => void) => {
    const point = ([clientX, clientY]: Point) => ({ clientX, clientY, pointerType: 'mouse' });
    fireEvent.pointerDown(start, { button: 0, buttons: 1, ...point(from) });
    fireEvent.pointerMove(start, { buttons: 1, ...point(to) });
    return () => void fireEvent.pointerUp(start, point(to));
  },
};

const DRAGS = [
  ['DayRuler', 'finger', ruler],
  ['DayRuler', 'mouse', ruler],
  ['ScheduleGrid', 'finger', grid],
  ['ScheduleGrid', 'mouse', grid],
] as const;

const press = (repeat = false): boolean => fireEvent.keyDown(document.body, { key: 'Escape', repeat });
const release = (): boolean => fireEvent.keyUp(document.body, { key: 'Escape' });

/** `dragged` in an open modal, with a drag of it running. */
function dragInModal(dragged: Dragged, by: keyof typeof BY) {
  const onClose = vi.fn();
  const heardUp = vi.fn();
  const { ui, reports } = dragged.draw();
  render(
    <UiProvider theme={{ mode: 'light' }}>
      <Modal visible onRequestClose={onClose}>
        <View {...webKeyUp(heardUp)}>{ui}</View>
      </Modal>
    </UiProvider>,
  );
  const before = dragged.area().innerHTML;
  const letGo = BY[by](dragged.on(), dragged);
  expect(dragged.area().innerHTML).not.toBe(before);
  return { onClose, heardUp, reports, letGo };
}

describe('Escape in a drag inside a react-native Modal, in a browser', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    windowOf(1280);
    standRows();
    givePointers();
    hand = new Hand();
  });
  afterEach(() => {
    hand.lift();
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(DRAGS)('drops the drag of a %s by %s and keeps the modal open, and the next Escape closes it', (_name, by, dragged) => {
    const { onClose, reports, letGo } = dragInModal(dragged, by);
    press();
    release();
    letGo();
    for (const report of reports) expect(report).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    press();
    release();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the modal open while the key is held, however late it comes up', () => {
    const { onClose, letGo } = dragInModal(ruler, 'mouse');
    press();
    letGo();
    press(true);
    fireEvent.keyUp(document.body, { key: 'a' });
    act(() => void vi.advanceTimersByTime(5000));
    release();
    expect(onClose).not.toHaveBeenCalled();
  });

  // The week grid's buttons show their ring at that release.
  it('still tells what holds the focus of the release', () => {
    const { onClose, heardUp, letGo } = dragInModal(grid, 'mouse');
    press();
    letGo();
    fireEvent.keyUp(targetIn('bia', 3), { key: 'Escape' });
    expect(heardUp).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes the modal at the next Escape when the first one came up in another window', () => {
    const { onClose, letGo } = dragInModal(ruler, 'mouse');
    press();
    letGo();
    press();
    release();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
