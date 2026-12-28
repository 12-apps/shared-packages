import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type * as React from 'react';
import type * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { DayRuler } from './DayRuler.native';
import type { DayRulerProps } from './DayRuler.types.native';
import { DAY_RULER_LABELS } from './day-ruler-words.native';
import { touch } from '../../../platform/__tests__/touch.fixture';
import { LONG_PRESS_MS } from '../../../platform/long-press-drag.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { liftAll } from '../ScheduleGrid/__tests__/native-drag.fixture';
import { windowOf } from '../ScheduleGrid/__tests__/native-grid.native';

/** What only a device calls, as the ruler and its bar were last handed it: a browser drops these props. */
const handed = vi.hoisted((): { surface: ReactNative.ViewProps[]; bar: ReactNative.PressableProps[] } => ({ surface: [], bar: [] }));

/** A device by its name: no browser, no keys, and a voice that is told what to say. */
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactNative>();
  const View = (props: ReactNative.ViewProps & React.RefAttributes<ReactNative.View>): React.JSX.Element => {
    if ('onAccessibilityEscape' in props) handed.surface.push(props);
    return <actual.View {...props} />;
  };
  const Pressable = (props: ReactNative.PressableProps & React.RefAttributes<ReactNative.View>): React.JSX.Element => {
    if (props.testID === 'dr-block-p1') handed.bar.push(props);
    return <actual.Pressable {...props} />;
  };
  return {
    ...actual,
    View,
    Pressable,
    Platform: { ...actual.Platform, OS: 'ios' },
    AccessibilityInfo: { ...actual.AccessibilityInfo, announceForAccessibilityWithOptions: vi.fn() },
  };
});

const at = (suffix: string): HTMLElement => screen.getByTestId(`dr-${suffix}`);
const actionsOfBar = (): string[] | undefined => handed.bar.at(-1)?.accessibilityActions?.map(({ name }) => name);

const on = { onCreate: vi.fn(), onMove: vi.fn(), onResize: vi.fn(), onBlockClick: vi.fn() };
const ANA = { id: 'ana', label: 'Ana', blocks: [{ id: 'p1', start: 8, end: 14, label: '08:00–14:00', tone: 'plan', movable: true, resizable: true }] } as const;
const BIA = { id: 'bia', label: 'Bia', blocks: [] };
const tree = (rows: DayRulerProps['rows'] = [ANA, BIA]): React.JSX.Element => (
  <UiProvider theme={{ mode: 'light' }}>
    <DayRuler {...on} rows={rows} labels={DAY_RULER_LABELS['pt-BR']} dataTestId="dr" touchDrag="always" />
  </UiProvider>
);

/** A track starts at 0 and gives an hour 50 px, from 06:00. */
const place = (hour: number): readonly [number, number] => [(hour - 6) * 50, 20];
const hold = (target: Element, hour: number): void => {
  touch(target, 'touchstart', place(hour), 1000);
  act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
};

describe('DayRuler (native) on a device, while a finger holds', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    handed.surface.length = 0;
    handed.bar.length = 0;
    windowOf(1280);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 1000, top: 0, height: 40 } as DOMRect);
  });
  afterEach(() => {
    liftAll();
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('lets go of what a finger holds at the reader’s escape gesture, which is the system’s otherwise', () => {
    render(tree());
    const bar = at('block-p1');
    expect(handed.surface.at(-1)?.onAccessibilityEscape).toBeUndefined();
    hold(bar, 10);
    touch(bar, 'touchmove', place(12), 1500);
    act(() => handed.surface.at(-1)?.onAccessibilityEscape?.());
    act(() => void vi.advanceTimersByTime(20));
    touch(bar, 'touchend', place(12), 2500);
    expect(on.onMove).not.toHaveBeenCalled();
    expect(at('live')).toHaveTextContent('Arraste cancelado');
  });

  it('gives the other bars their own actions back once the held row is gone, with the finger still down', () => {
    const { rerender } = render(tree());
    const own = actionsOfBar();
    expect(own).toHaveLength(6);
    hold(at('create-bia'), 10);
    expect(actionsOfBar()).toEqual(['cancelDrag']);
    rerender(tree([ANA]));
    expect(actionsOfBar()).toEqual(own);
  });

  it('throws nothing at a hold, and opens a bar once at a tap, where a view cannot say where it is: React Native before 0.82', () => {
    vi.mocked(Element.prototype.getBoundingClientRect).mockRestore();
    const known = Object.getOwnPropertyDescriptor(Element.prototype, 'getBoundingClientRect')!;
    Object.defineProperty(Element.prototype, 'getBoundingClientRect', { configurable: true, value: undefined });
    onTestFinished(() => void Object.defineProperty(Element.prototype, 'getBoundingClientRect', known));
    render(tree());
    const bar = at('block-p1');
    expect(() => hold(bar, 10)).not.toThrow();
    touch(bar, 'touchmove', place(12), 1500);
    touch(bar, 'touchend', place(12), 1600);
    expect(on.onMove).not.toHaveBeenCalled();
    expect(on.onBlockClick).not.toHaveBeenCalled();
    touch(bar, 'touchstart', place(10), 3000);
    touch(bar, 'touchend', place(10), 3100);
    // The press this lane hears as a click.
    fireEvent.click(bar);
    expect(on.onBlockClick.mock.calls).toEqual([['p1']]);
  });
});
