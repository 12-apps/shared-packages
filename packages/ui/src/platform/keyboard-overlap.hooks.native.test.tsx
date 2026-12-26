import { act, renderHook } from '@testing-library/react';
import * as React from 'react';
import type { LayoutChangeEvent, View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

/** The device: its platform, what `Keyboard.metrics()` answers, and who listens. */
const device = vi.hoisted(() => ({
  os: 'android',
  metrics: undefined as undefined | (() => { screenY: number } | undefined),
  listeners: new Set<{ name: string; hear: (event: unknown) => void }>(),
}));

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    Platform: { ...actual.Platform, get OS() { return device.os; } },
    Keyboard: {
      get metrics() { return device.metrics; },
      addListener: (name: string, hear: (event: unknown) => void) => {
        const entry = { name, hear };
        device.listeners.add(entry);
        return { remove: () => device.listeners.delete(entry) };
      },
    },
  };
});

const WINDOW = 640;
const KEYBOARD_TOP = 340;

const up = (): { screenY: number } => ({ screenY: KEYBOARD_TOP });
const down = (): undefined => undefined;

function send(name: string, screenY = WINDOW): void {
  act(() => {
    for (const listener of [...device.listeners]) {
      if (listener.name === name) listener.hear({ endCoordinates: { screenY } });
    }
  });
}

/** What `Keyboard.metrics()` answers from now on, as when the keyboard moves. */
function metricsBecome(metrics: typeof device.metrics): void {
  Object.assign(device, { metrics });
}

type Hooks = typeof import('./keyboard-overlap.native');

/** Each hook on a view that ends at the window's foot; `overlap()` is what it answers now. */
const MOUNTS: Array<[string, (hooks: Hooks) => () => number]> = [
  ['useKeyboardOverlap', ({ useKeyboardOverlap }) => {
    const { result } = renderHook(() => useKeyboardOverlap());
    act(() => result.current.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 360, height: WINDOW } } } as LayoutChangeEvent));
    return () => result.current.overlap;
  }],
  ['useKeyboardOverlapInWindow', ({ useKeyboardOverlapInWindow }) => {
    const { result } = renderHook(() => useKeyboardOverlapInWindow());
    const view: Pick<View, 'measureInWindow'> = { measureInWindow: (tell) => tell(0, 100, 360, WINDOW - 100) };
    result.current.ref.current = view as View;
    act(() => result.current.onLayout({} as LayoutChangeEvent));
    return () => result.current.overlap;
  }],
];

/** The hooks as that device loads them: the platform's events are chosen as the module loads. */
async function hooksOn(os: typeof device.os, metrics: typeof device.metrics): Promise<Hooks> {
  Object.assign(device, { os, metrics });
  vi.resetModules();
  return import('./keyboard-overlap.native');
}

describe.each(MOUNTS)('%s, for what mounts while the keyboard is already there', (_name, mount) => {
  const mountOn = async (os: typeof device.os, metrics: typeof device.metrics): Promise<() => number> =>
    mount(await hooksOn(os, metrics));

  describe.each(['ios', 'android'] as const)('on %s', (os) => {
    const hide = os === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = os === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';

    it('counts a keyboard that is up at once, with no event, and drops it as it leaves', async () => {
      const overlap = await mountOn(os, up);
      expect(overlap()).toBe(WINDOW - KEYBOARD_TOP);
      send(hide);
      expect(overlap()).toBe(0);
    });

    it.each([['down', down], ['not told by the renderer', undefined]])('counts nothing while it is %s, then follows it', async (_state, metrics) => {
      const overlap = await mountOn(os, metrics);
      expect(overlap()).toBe(0);
      send(show, KEYBOARD_TOP);
      expect(overlap()).toBe(WINDOW - KEYBOARD_TOP);
    });

    it('drops one that was already leaving once it is gone', async () => {
      const overlap = await mountOn(os, up);
      expect(overlap()).toBe(WINDOW - KEYBOARD_TOP);
      send('keyboardDidHide');
      expect(overlap()).toBe(0);
    });
  });

  it('keeps one that iOS has announced again when the last one\'s keyboardDidHide comes late', async () => {
    const overlap = await mountOn('ios', up);
    send('keyboardWillHide');
    send('keyboardWillShow', KEYBOARD_TOP);
    send('keyboardDidHide');
    expect(overlap()).toBe(WINDOW - KEYBOARD_TOP);
  });

  it('counts one that iOS announced before it mounted, once it is up', async () => {
    // Mounted between the two: `keyboardWillShow` is missed, and `metrics()` has nothing yet.
    const overlap = await mountOn('ios', down);
    expect(overlap()).toBe(0);
    send('keyboardDidShow', KEYBOARD_TOP);
    expect(overlap()).toBe(WINDOW - KEYBOARD_TOP);
  });

  it('drops that one as iOS says it leaves', async () => {
    const overlap = await mountOn('ios', down);
    send('keyboardDidShow', KEYBOARD_TOP);
    send('keyboardWillHide');
    expect(overlap()).toBe(0);
  });

  it('leaves out one that iOS has said is leaving when its keyboardDidShow comes late', async () => {
    const overlap = await mountOn('ios', up);
    send('keyboardWillHide');
    send('keyboardDidShow', KEYBOARD_TOP);
    expect(overlap()).toBe(0);
  });
});

describe('useKeyboardTop for a caller that listens only while it needs to (a panel while it is open)', () => {
  /** Mounts the hook; `turn(listen)` answers every value it commits (what a frame paints), as `listen` changes. */
  async function probe(metrics: typeof device.metrics, listen: boolean): Promise<(listen: boolean) => Array<number | null>> {
    const { useKeyboardTop } = await hooksOn('android', metrics);
    const answers: Array<number | null> = [];
    const { rerender } = renderHook(({ on }: { on: boolean }) => {
      const top = useKeyboardTop(on);
      React.useLayoutEffect(() => {
        answers.push(top);
      });
      return top;
    }, { initialProps: { on: listen } });
    return (on) => {
      const from = answers.length;
      act(() => rerender({ on }));
      return answers.slice(from);
    };
  }

  it('answers a keyboard that rose while it was not listening from its first render on', async () => {
    const turn = await probe(down, false);
    metricsBecome(up);
    send('keyboardDidShow', KEYBOARD_TOP);
    expect(turn(true)).toEqual([KEYBOARD_TOP]);
  });

  it('forgets a keyboard that fell while it was not listening from its first render on', async () => {
    const turn = await probe(up, true);
    expect(turn(true)).toEqual([KEYBOARD_TOP]);
    turn(false);
    metricsBecome(down);
    send('keyboardDidHide');
    expect(turn(true)).toEqual([null]);
  });
});
