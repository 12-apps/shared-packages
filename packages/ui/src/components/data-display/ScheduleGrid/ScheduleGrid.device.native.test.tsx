/* eslint-disable test-flakiness/no-element-removal-check -- render is synchronous: absence is the assertion. */
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import type * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { givePointers, host, pressAndMove, SHIFT, standRows, targetIn } from './__tests__/native-drag.fixture';
import { at, draw, LayoutObserver, windowOf } from './__tests__/native-grid.native';

const spoken = vi.hoisted(() => ({ words: vi.fn(), focus: vi.fn() }));

/** A device by its name: no browser, no keys, and a voice that is told what to say. */
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactNative>();
  return {
    ...actual,
    Platform: { ...actual.Platform, OS: 'ios' },
    AccessibilityInfo: { ...actual.AccessibilityInfo, announceForAccessibilityWithOptions: spoken.words, sendAccessibilityEvent: spoken.focus },
  };
});

describe('ScheduleGrid (native) on a device', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    windowOf(1280);
    standRows();
    givePointers();
    spoken.focus.mockClear();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('draws edge grips only where a finger can take them', () => {
    const { props } = host();
    const { again } = draw(props);
    expect(screen.queryByTestId('sg-grip-l-s1')).not.toBeInTheDocument();
    again({ ...props, touchDrag: 'wide' });
    expect(at('grip-l-s1')).toBeInTheDocument();
  });

  it('scrolls the days only while they do not fit', () => {
    draw();
    expect(at('scroll')).toHaveStyle({ overflowX: 'hidden' });
    cleanup();
    windowOf(390);
    draw();
    expect(at('scroll')).toHaveStyle({ overflowX: 'auto' });
  });

  it('never listens for a mouse', () => {
    const { on, props } = host();
    draw(props);
    pressAndMove(at('block-s1'), [at('cell-ana-5')]);
    fireEvent.pointerUp(at('cell-ana-5'));
    expect(on.onMove).not.toHaveBeenCalled();
  });

  it('gives the reader’s focus to the block a "+" made, once', () => {
    const { props } = host();
    const { again } = draw(props);
    fireEvent.click(targetIn('ana', 5));
    expect(spoken.focus).not.toHaveBeenCalled();
    const made = { ...props, cell: (rowId: string, day: number) => ({ blocks: rowId === 'ana' && day === 5 ? [{ ...SHIFT, id: 'new' }] : [] }) };
    act(() => again(made));
    expect(spoken.focus).toHaveBeenCalledExactlyOnceWith(at('block-new'), 'focus');
    again({ ...made, 'aria-label': 'Outra semana' });
    expect(spoken.focus).toHaveBeenCalledOnce();
  });
});
