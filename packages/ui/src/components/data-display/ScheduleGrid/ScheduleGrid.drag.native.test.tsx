/* eslint-disable test-flakiness/no-element-removal-check -- render is synchronous: absence is the assertion. */
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  holdAndMove,
  givePointers,
  host,
  liftAll,
  liftFrom,
  middleOf,
  pressAndMove,
  standRows,
  targetIn,
  type Place,
} from './__tests__/native-drag.fixture';
import { at, draw, LayoutObserver, windowOf } from './__tests__/native-grid.native';
import { touch } from '../../../platform/__tests__/touch.fixture';
import { LONG_PRESS_MS } from '../../../platform/long-press-drag.native';

const cell = (...[rowId, day]: Place): HTMLElement => at(`cell-${rowId}-${day}`);
const ghosts = (text: string): number => screen.queryAllByText(text, { ignore: '[data-sg-line]' }).length;
const PREVIEW = '11:00–19:00';
const HOURS = '08:00–14:00';
const grip = (side: 'l' | 'r'): HTMLElement => at(`grip-${side}-s1`);

describe('ScheduleGrid (native) drags', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    windowOf(1280);
    standRows();
    givePointers();
  });
  afterEach(() => {
    liftAll();
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('with a mouse', () => {
    it('creates on every open day it crossed, showing the host’s hours in each', () => {
      const { on, props } = host();
      draw(props);
      pressAndMove(targetIn('ana', 2), [cell('ana', 5)]);
      expect(ghosts(PREVIEW)).toBe(2);
      expect(screen.getAllByText(PREVIEW)[0]).toHaveAttribute('aria-hidden', 'true');
      fireEvent.pointerUp(cell('ana', 5));
      expect(on.onCreate).toHaveBeenCalledExactlyOnceWith('ana', [2, 5]);
      expect(ghosts(PREVIEW)).toBe(0);
    });

    it('copies by either edge, the block’s own day left out', () => {
      const { on, props } = host();
      draw(props);
      pressAndMove(grip('r'), [cell('ana', 2)]);
      expect(ghosts(HOURS)).toBe(1);
      fireEvent.pointerUp(cell('ana', 2));
      pressAndMove(grip('l'), [cell('ana', 0)]);
      fireEvent.pointerUp(cell('ana', 0));
      expect(on.onCopy.mock.calls).toEqual([['s1', [2]], ['s1', [0]]]);
      expect(on.onMove).not.toHaveBeenCalled();
    });

    it('moves by the middle to another person’s day, the click after it ignored', () => {
      const { on, props } = host();
      draw(props);
      pressAndMove(at('block-s1'), [cell('bia', 5)]);
      fireEvent.pointerUp(cell('bia', 5));
      fireEvent.click(at('block-s1'));
      expect(on.onMove).toHaveBeenCalledExactlyOnceWith('s1', 'bia', 5);
      expect(on.onBlockClick).not.toHaveBeenCalled();
      vi.runAllTimers();
      fireEvent.click(at('block-s1'));
      expect(on.onBlockClick).toHaveBeenCalledExactlyOnceWith('s1');
    });

    it.each([
      ['blocked', 'ana', 3],
      ['closed', 'ana', 4],
      ['taken', 'bia', 2],
    ] as const)('refuses a %s day', (_what, rowId, day) => {
      const { on, props } = host();
      draw(props);
      pressAndMove(at('block-s1'), [cell(rowId, day)]);
      fireEvent.pointerUp(cell(rowId, day));
      expect(on.onMove).not.toHaveBeenCalled();
    });

    it('is abandoned by Escape and by the window losing focus', () => {
      const { on, props } = host();
      draw(props);
      for (const leave of [() => fireEvent.keyDown(document.body, { key: 'Escape' }), () => fireEvent.blur(window)]) {
        pressAndMove(targetIn('ana', 5), [cell('ana', 6)]);
        expect(ghosts(PREVIEW)).toBe(2);
        leave();
        expect(ghosts(PREVIEW)).toBe(0);
        fireEvent.pointerUp(cell('ana', 6));
      }
      expect(on.onCreate).not.toHaveBeenCalled();
    });

    it('has nothing to drag in a read-only week, on a fixed block, or by touch', () => {
      const { on, props } = host();
      const { again } = draw({ ...props, readOnly: true });
      expect(screen.queryByTestId('sg-grip-l-s1')).toBeNull();
      pressAndMove(at('block-s1'), [cell('ana', 5)]);
      fireEvent.pointerUp(cell('ana', 5));
      again(props);
      expect(screen.queryByTestId('sg-grip-l-b1')).toBeNull();
      pressAndMove(at('block-b1'), [cell('ana', 5)]);
      fireEvent.pointerUp(cell('ana', 5));
      pressAndMove(at('block-s1'), [cell('ana', 5)], 'touch');
      fireEvent.pointerUp(cell('ana', 5));
      expect(on.onMove).not.toHaveBeenCalled();
    });

    it('has no edge grips in a phone-sized pane, where a copy is a screen reader’s or a key’s', () => {
      windowOf(390);
      draw(host().props);
      expect(screen.queryByTestId('sg-grip-l-s1')).toBeNull();
    });
  });

  describe('with a finger', () => {
    it('does not, unless the host turns it on for this width', () => {
      const { on, props } = host();
      const { again } = draw(props);
      const from = at('block-s1');
      holdAndMove(['ana', 1], [['ana', 5]]);
      liftFrom(from, ['ana', 5]);
      windowOf(599);
      again({ ...props, touchDrag: 'wide' });
      holdAndMove(['ana', 1], [['ana', 5]]);
      liftFrom(at('block-s1'), ['ana', 5]);
      expect(on.onMove).not.toHaveBeenCalled();
    });

    it.each([['wide', 600], ['always', 320]] as const)('moves a block after a long press with %s at %i', (touchDrag, width) => {
      const { on, props } = host();
      windowOf(width);
      draw({ ...props, touchDrag });
      holdAndMove(['ana', 1], [['bia', 4], ['bia', 5]]);
      expect(on.onMove).not.toHaveBeenCalled();
      liftFrom(at('block-s1'), ['bia', 5]);
      expect(on.onMove).toHaveBeenCalledExactlyOnceWith('s1', 'bia', 5);
    });

    it('creates across the days of one person, whatever line the finger strays to', () => {
      const { on, props } = host();
      draw({ ...props, touchDrag: 'always' });
      const from = targetIn('bia', 3);
      holdAndMove(['bia', 3], [['ana', 5]]);
      expect(ghosts(PREVIEW)).toBe(3);
      liftFrom(from, ['ana', 5]);
      expect(on.onCreate).toHaveBeenCalledExactlyOnceWith('bia', [3, 4, 5]);
    });

    it('copies by an edge, and moves nothing', () => {
      const { on, props } = host();
      draw({ ...props, touchDrag: 'always' });
      const edge = grip('r');
      holdAndMove(['ana', 1], [['ana', 2]], edge);
      liftFrom(edge, ['ana', 2]);
      expect(on.onCopy).toHaveBeenCalledExactlyOnceWith('s1', [2]);
      expect(on.onMove).not.toHaveBeenCalled();
    });

    it('lights the held block’s own day and stops the sideways scroll until it lifts', () => {
      const { props } = host();
      windowOf(390);
      draw({ ...props, touchDrag: 'always' });
      const border = (): string => getComputedStyle(cell('ana', 1)).borderTopColor;
      const overflow = (): string => getComputedStyle(at('scroll')).overflowX;
      const quiet = { border: border(), overflow: overflow() };
      holdAndMove(['ana', 1], []);
      expect(border()).not.toBe(quiet.border);
      expect(overflow()).toBe('hidden');
      liftFrom(at('block-s1'), ['ana', 1]);
      expect({ border: border(), overflow: overflow() }).toEqual(quiet);
    });

    it('holds nothing when a second finger lands on the grid before the first has rested', () => {
      const { props } = host();
      draw({ ...props, touchDrag: 'always' });
      const border = (): string => getComputedStyle(cell('ana', 1)).borderTopColor;
      const quiet = border();
      touch(at('block-s1'), 'touchstart', middleOf('ana', 1), 1000);
      touch(cell('bia', 4), 'touchstart', middleOf('bia', 4), 1100, [middleOf('ana', 1), middleOf('bia', 4)]);
      act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
      expect(border()).toBe(quiet);
    });

    it('drops nothing when the system takes the finger, or the week becomes read-only', () => {
      const { on, props } = host();
      const { again } = draw({ ...props, touchDrag: 'always' });
      const from = at('block-s1');
      holdAndMove(['ana', 1], [['ana', 5]]);
      touch(from, 'touchcancel', [0, 0], 2400);
      holdAndMove(['ana', 1], [['ana', 5]]);
      again({ ...props, touchDrag: 'always', readOnly: true });
      liftFrom(from, ['ana', 5]);
      expect(on.onMove).not.toHaveBeenCalled();
    });

    it('drops nothing when the week starts to load under it, nor when that week is back', () => {
      const { on, props } = host();
      const { again } = draw({ ...props, touchDrag: 'always' });
      const from = at('block-s1');
      holdAndMove(['ana', 1], [['ana', 5]]);
      again({ ...props, touchDrag: 'always', loading: true });
      again({ ...props, touchDrag: 'always' });
      liftFrom(from.isConnected ? from : document.body, ['ana', 5]);
      expect(on.onMove).not.toHaveBeenCalled();
      expect(at('cell-ana-5').style.borderColor).toBe(at('cell-ana-4').style.borderColor);
    });

    it('keeps the last day it was over when it lifts past the days', () => {
      const { on, props } = host();
      draw({ ...props, touchDrag: 'always' });
      const from = at('block-s1');
      holdAndMove(['ana', 1], [['ana', 5]]);
      touch(from, 'touchmove', [100, 130], 2000);
      touch(from, 'touchmove', [500, 390], 2100);
      touch(from, 'touchend', [500, 390], 2200);
      expect(on.onMove).toHaveBeenCalledExactlyOnceWith('s1', 'ana', 5);
    });
  });
});
