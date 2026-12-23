/* eslint-disable test-flakiness/no-element-removal-check -- render is synchronous: absence is the assertion. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type * as React from 'react';
import type * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DayRuler } from './DayRuler.native';
import type { DayRulerProps } from './DayRuler.types.native';
import { DAY_RULER_LABELS } from './day-ruler-words.native';
import { touch } from '../../../platform/__tests__/touch.fixture';
import { LONG_PRESS_MS } from '../../../platform/long-press-drag.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { givePointers } from '../ScheduleGrid/__tests__/native-drag.fixture';
import { windowOf } from '../ScheduleGrid/__tests__/native-grid.native';

const views = vi.hoisted((): object[] => []);

/** A device by its name: no browser and no keys. */
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactNative>();
  const View = (props: ReactNative.ViewProps & React.RefAttributes<ReactNative.View>): React.JSX.Element => {
    views.push(props);
    return <actual.View {...props} />;
  };
  return { ...actual, View, Platform: { ...actual.Platform, OS: 'ios' } };
});

const layerOf = (id: string) => (views as ReactNative.ViewProps[]).filter(({ testID }) => testID === `dr-create-${id}`).at(-1);
const at = (suffix: string): HTMLElement => screen.getByTestId(`dr-${suffix}`);

const on = { onCreate: vi.fn(), onMove: vi.fn(), onResize: vi.fn() };
const tree = (more: Partial<DayRulerProps>): React.JSX.Element => (
  <UiProvider theme={{ mode: 'light' }}>
    <DayRuler
      {...on}
      rows={[
        { id: 'ana', label: 'Ana', blocks: [{ id: 'p1', start: 8, end: 14, label: '08:00–14:00', title: 'plano da semana', tone: 'plan', movable: true }] },
        { id: 'bia', label: 'Bia', blocks: [] },
      ]}
      labels={DAY_RULER_LABELS['pt-BR']}
      dataTestId="dr"
      {...more}
    />
  </UiProvider>
);

/** A track starts at 0 and gives an hour 50 px, from 06:00. */
const xOf = (hour: number): number => (hour - 6) * 50;
const hold = (target: Element, from: number, to: number): void => {
  touch(target, 'touchstart', [xOf(from), 20], 1000);
  act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
  touch(target, 'touchmove', [xOf(to), 20], 1500);
  touch(target, 'touchend', [xOf(to), 20], 2500);
};

describe('DayRuler (native) on a device', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    views.length = 0;
    windowOf(1280);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 1000, top: 0, height: 40 } as DOMRect);
    givePointers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('says whose a block is, which a browser reads from the row', () => {
    render(tree({}));
    expect(at('block-p1')).toHaveAccessibleName('Ana, 08:00–14:00, plano da semana');
  });

  it('creates by a reader’s tap on the empty track, and has no such button where nothing is created', () => {
    const { rerender } = render(tree({ now: 10 }));
    const layer = layerOf('bia');
    expect(layer).toMatchObject({ accessible: true, role: 'button', 'aria-label': 'Agendar Bia' });
    act(() => layer?.onAccessibilityAction?.({ nativeEvent: { actionName: 'activate' } } as ReactNative.AccessibilityActionEvent));
    expect(on.onCreate).toHaveBeenCalledExactlyOnceWith('bia', 10, 14);
    rerender(tree({ readOnly: true }));
    expect(screen.queryByTestId('dr-create-bia')).toBeNull();
  });

  it('never listens for a mouse', () => {
    render(tree({}));
    fireEvent.pointerDown(at('block-p1'), { button: 0, buttons: 1, pointerType: 'mouse', clientX: xOf(10) });
    fireEvent.pointerMove(window, { buttons: 1, pointerType: 'mouse', clientX: xOf(12) });
    fireEvent.pointerUp(window, { pointerType: 'mouse' });
    expect(on.onMove).not.toHaveBeenCalled();
  });

  it('creates and moves with a finger where the host turned it on', () => {
    render(tree({ touchDrag: 'always' }));
    hold(at('create-bia'), 12, 15);
    expect(on.onCreate).toHaveBeenCalledExactlyOnceWith('bia', 12, 15);
    hold(at('block-p1'), 10, 12);
    expect(on.onMove).toHaveBeenCalledExactlyOnceWith('p1', 10, 16);
  });

  it('creates the usual hours when a finger holds the empty track and lifts there', () => {
    render(tree({ touchDrag: 'always' }));
    const layer = at('create-bia');
    touch(layer, 'touchstart', [xOf(12), 20], 1000);
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
    touch(layer, 'touchend', [xOf(12), 20], 1600);
    expect(on.onCreate).toHaveBeenCalledExactlyOnceWith('bia', 12, 16);
  });

  it.each([['before', true], ['after', false]])('opens a bar held in place once when its press comes %s the lift, and at a reader’s next', (_order, pressFirst) => {
    const onBlockClick = vi.fn();
    render(tree({ touchDrag: 'always', onBlockClick }));
    const bar = at('block-p1');
    const lift = (): void => touch(bar, 'touchend', [xOf(10), 20], 1600);
    // The press this lane hears as a click.
    const press = (): boolean => fireEvent.click(bar);
    touch(bar, 'touchstart', [xOf(10), 20], 1000);
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
    for (const next of pressFirst ? [press, lift] : [lift, press]) next();
    expect(onBlockClick.mock.calls).toEqual([['p1']]);
    // A reader presses with no finger on the glass.
    act(() => void vi.advanceTimersByTime(1));
    press();
    expect(onBlockClick.mock.calls).toEqual([['p1'], ['p1']]);
  });

  it('opens a bar held by its reach past the row, with a finger that shakes', () => {
    const onBlockClick = vi.fn();
    render(tree({ touchDrag: 'always', onBlockClick }));
    touch(at('block-p1'), 'touchstart', [xOf(10), 42], 1000);
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
    touch(at('block-p1'), 'touchend', [xOf(10), 44], 1600);
    expect(onBlockClick.mock.calls).toEqual([['p1']]);
  });

  it('opens a bar at a reader’s press after the system took the finger that held it', () => {
    const onBlockClick = vi.fn();
    render(tree({ touchDrag: 'always', onBlockClick }));
    const bar = at('block-p1');
    touch(bar, 'touchstart', [xOf(10), 20], 1000);
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
    touch(bar, 'touchcancel', [xOf(10), 20], 1600);
    expect(onBlockClick).not.toHaveBeenCalled();
    fireEvent.click(bar);
    expect(onBlockClick.mock.calls).toEqual([['p1']]);
  });

  it('does not open a bar held when the ruler turned read-only, and opens it at the next tap', () => {
    const onBlockClick = vi.fn();
    const { rerender } = render(tree({ touchDrag: 'always', onBlockClick }));
    touch(at('block-p1'), 'touchstart', [xOf(10), 20], 1000);
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
    rerender(tree({ touchDrag: 'always', onBlockClick, readOnly: true }));
    touch(at('block-p1'), 'touchend', [xOf(10), 20], 1600);
    // The press this lane hears as a click.
    fireEvent.click(at('block-p1'));
    expect(onBlockClick).not.toHaveBeenCalled();
    touch(at('block-p1'), 'touchstart', [xOf(10), 20], 2000);
    touch(at('block-p1'), 'touchend', [xOf(10), 20], 2100);
    fireEvent.click(at('block-p1'));
    expect(onBlockClick.mock.calls).toEqual([['p1']]);
  });
});
