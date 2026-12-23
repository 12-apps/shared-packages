/* eslint-disable test-flakiness/no-element-removal-check -- render is synchronous: absence is the assertion. */
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import type * as React from 'react';
import type * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { givePointers, holdAndMove, host, liftAll, liftFrom, pressAndMove, SHIFT, standRows, targetIn } from './__tests__/native-drag.fixture';
import { at, draw, LayoutObserver, windowOf } from './__tests__/native-grid.native';

const spoken = vi.hoisted(() => ({ words: vi.fn(), focus: vi.fn() }));
/** What only a device calls, as the grid and its blocks were last handed it: a browser drops these props. */
const handed = vi.hoisted((): { grid: ReactNative.ViewProps[]; block: ReactNative.PressableProps[] } => ({ grid: [], block: [] }));

/** A device by its name: no browser, no keys, and a voice that is told what to say. */
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactNative>();
  const View = (props: ReactNative.ViewProps & React.RefAttributes<ReactNative.View>): React.JSX.Element => {
    if (props.role === 'table') handed.grid.push(props);
    return <actual.View {...props} />;
  };
  const Pressable = (props: ReactNative.PressableProps & React.RefAttributes<ReactNative.View>): React.JSX.Element => {
    if (props.testID === 'sg-block-s1') handed.block.push(props);
    return <actual.Pressable {...props} />;
  };
  return {
    ...actual,
    View,
    Pressable,
    Platform: { ...actual.Platform, OS: 'ios' },
    AccessibilityInfo: { ...actual.AccessibilityInfo, announceForAccessibilityWithOptions: spoken.words, sendAccessibilityEvent: spoken.focus },
  };
});

/** The grid speaks a frame after the act, so that the same words twice are heard twice. */
const stopClock = (): void => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
const nextFrame = (): void => act(() => void vi.advanceTimersByTime(20));

describe('ScheduleGrid (native) on a device', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    windowOf(1280);
    standRows();
    givePointers();
    spoken.focus.mockClear();
    spoken.words.mockClear();
  });
  afterEach(() => {
    liftAll();
    cleanup();
    vi.useRealTimers();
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

  it('speaks what a reader’s action did, after what is being said', () => {
    stopClock();
    const { props } = host();
    draw(props);
    const asked = { nativeEvent: { actionName: 'moveBack' } } as ReactNative.AccessibilityActionEvent;
    act(() => handed.block.at(-1)?.onAccessibilityAction?.(asked));
    nextFrame();
    expect(spoken.words).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('08:00–14:00 movido para Ana Lima'), { queue: true });
  });

  it('lets go of what a finger holds at the reader’s escape gesture, which is the system’s otherwise', () => {
    stopClock();
    const { on, props } = host();
    draw({ ...props, touchDrag: 'always' });
    const from = at('block-s1');
    expect(handed.grid.at(-1)?.onAccessibilityEscape).toBeUndefined();
    holdAndMove(['ana', 1], [['ana', 5]]);
    act(() => handed.grid.at(-1)?.onAccessibilityEscape?.());
    nextFrame();
    liftFrom(from, ['ana', 5]);
    expect(screen.getByTestId('sg-live')).toHaveTextContent('Arraste cancelado');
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
