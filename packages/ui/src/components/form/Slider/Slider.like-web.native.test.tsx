/**
 * The native Slider beside the web one.
 *
 * Each row gives both Sliders the same host and the same keys, and compares what
 * they show and which end has the focus, right after each key and after each host
 * answer. The web's result is the expected one: MUI moves the focus at the key
 * press, whatever the host does. An adjust action is one arrow key on the web.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { flushSync } from 'react-dom';
import type { AccessibilityActionEvent } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Slider as NativeSlider } from './Slider.native';

type Pair = [number, number];

/** What each thumb last gave its `View`: react-native-web drops the adjust action. */
const adjustable = new Map<unknown, (event: AccessibilityActionEvent) => void>();
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const View = React.forwardRef<unknown, React.ComponentProps<typeof actual.View>>((props, ref) => {
    if (props.role === 'slider' && props.onAccessibilityAction) adjustable.set(props['aria-label'], props.onAccessibilityAction);
    return React.createElement(actual.View as React.ElementType, { ...props, ref });
  });
  return { ...actual, View };
});

/** By its full file name: in this lane `./Slider` is the native one. */
const { Slider: WebSlider } = await vi.importActual<typeof import('./Slider')>('./Slider.tsx');

/** What a host puts on the screen for the values it is handed; `null` is no answer at all. */
type Host = (next: Pair, shown: Pair) => Pair | null;
const each = (correct: (value: number) => number): Host => ([low, high]) => [correct(low), correct(high)];
const nearest = (grid: number): Host => each((value) => Math.round(value / grid) * grid);
const lowDown = (gap: number): Host => ([low, high]) => (high - low < gap ? [Math.max(0, high - gap), high] : [low, high]);
const highUp = (gap: number): Host => ([low, high]) => (high - low < gap ? [low, low + gap] : [low, high]);
const accepts: Host = (next) => next;
const refuses: Host = (_next, shown) => [...shown];
const HOSTS: Record<string, Host> = {
  accepts,
  refuses,
  'never answers': () => null,
  'rounds up to 5': each((value) => Math.ceil(value / 5) * 5),
  'rounds to the nearest 25': nearest(25),
  'rounds to the nearest 50': nearest(50),
  'rounds to the nearest 5000': nearest(5000),
  'caps at 42': each((value) => Math.min(42, value)),
  'keeps the ends 20 apart, lowering the low one': lowDown(20),
  'keeps the ends 20 apart, raising the high one': highUp(20),
  'keeps the ends 30 apart, lowering the low one': lowDown(30),
  'keeps the ends 30 apart, raising the high one': highUp(30),
};

/** The time between two quick keys, on the tests' fake clock. */
const GAP = 30;
interface Answer {
  delay: number;
  give: (apply: () => void) => void;
}
const after = (delay: number): Answer => ({
  delay,
  // eslint-disable-next-line test-flakiness/no-unconditional-wait -- the host's own delay, on a fake clock
  give: (apply) => void setTimeout(apply, delay),
});
const atOnce: Answer = { delay: 0, give: (apply) => apply() };
/** When the host's answer is on the screen. */
const ANSWERS: Record<string, Answer> = {
  'at once': atOnce,
  'after 100 ms': after(100),
  'inside the call': { delay: 0, give: (apply) => flushSync(apply) },
  'after a promise': { delay: 0, give: (apply) => void Promise.resolve().then(apply) },
  'in a transition': { delay: 0, give: (apply) => React.startTransition(apply) },
  'after 1200 ms': after(1200),
};

const RIGHT = 'ArrowRight';
const LEFT = 'ArrowLeft';
/** Keys pressed on `first`; `+` joins keys pressed before a slow host answers the first. */
type Keys = [first: 0 | 1, keys: string[]];
const KEYS: Keys[] = [
  [0, [RIGHT, RIGHT, 'End']],
  [0, [`${RIGHT}+Shift ${RIGHT}`, 'PageUp', 'Home']],
  [0, [`End+${LEFT}`, LEFT]],
  [1, [LEFT, LEFT, 'Home']],
  [1, [`PageDown+${LEFT}`, RIGHT]],
];
/** The same for the adjust action, which has no large step and no way to the ends. */
const ADJUSTS: Keys[] = [
  [0, [RIGHT, RIGHT, LEFT]],
  [0, [`${RIGHT}+${RIGHT}`, RIGHT]],
  [1, [LEFT, `${LEFT}+${RIGHT}`]],
];
/** Where the range (or the one value) starts, its step, its end and its marks. */
type Start = [start: Pair | number, step: number | null, max: number, marks?: Array<{ value: number }>];
const STARTS: Start[] = [
  [[40, 40], 1, 100],
  [[40, 45], 3, 100],
  [[70, 74], 1, 100],
  [[120, 124], 10, 1000],
  [[126, 130], 10, 1000],
  [[7450, 7480], 100, 100000],
  [[40, 60], 1, 100],
];

const ends = (): HTMLElement[] => screen.getAllByRole('slider', { hidden: true });
/** The end in use: the one with the focus, or `first` before any has it. */
const endInUse = (first: number): number => {
  const focused = ends().findIndex((end) => end === document.activeElement);
  return focused < 0 ? first : focused;
};
const values = (): string => ends().map((end) => end.getAttribute('aria-valuenow')).join(',');

type Step = (end: HTMLElement, key: string, shiftKey: boolean) => void;
const press: Step = (end, key, shiftKey) => void fireEvent.keyDown(end, { key, shiftKey });
/** What the platform does when a screen reader's user swipes up or down on the thumb. */
const adjust: Step = (end, key) => {
  const actionName = key === RIGHT ? 'increment' : 'decrement';
  act(() => adjustable.get(end.getAttribute('aria-label'))?.({ nativeEvent: { actionName } } as AccessibilityActionEvent));
};

interface Row {
  host: Host;
  answer: Answer;
  start: Start;
  keys: Keys;
}

const wait = (time: number): Promise<unknown> => act(() => vi.advanceTimersByTimeAsync(time));

/** What a person sees after each step and each answer: the values, and the end that has the focus. */
async function drive(Slider: React.ElementType, step: Step, row: Row): Promise<string[]> {
  const { host, answer, start: [start, size, max, marks], keys: [first, keys] } = row;
  const Held = (): React.JSX.Element => {
    const [value, setValue] = React.useState(start);
    const onChange = (_event: unknown, next: Pair | number): void => {
      // A host corrects a range; one value is always accepted.
      const answered = typeof next === 'number' || typeof value === 'number' ? next : host(next, value);
      if (answered) answer.give(() => setValue(answered));
    };
    const label = (index: number): string => `Ponta ${index}`;
    return <Slider value={value} step={size} max={max} marks={marks} getAriaLabel={label} onChange={onChange} />;
  };
  render(<Held />);
  const seen: string[] = [];
  const see = (): void => void seen.push(`${values()} f${endInUse(first)}`);
  for (const together of keys) {
    const quick = together.split('+');
    for (const pressed of quick) {
      step(ends()[endInUse(first)] as HTMLElement, pressed.replace('Shift ', ''), pressed.startsWith('Shift '));
      see();
      await wait(GAP);
    }
    // Up to the first answer, then one at a time, so each is drawn before the next.
    await wait(Math.max(0, answer.delay - quick.length * GAP));
    for (const _answer of quick) await wait(GAP);
    see();
  }
  cleanup();
  return seen;
}

/** Each row where the native Slider does not do what the web one does. */
async function differences(step: Step, rows: Row[]): Promise<string[]> {
  const differ: string[] = [];
  for (const row of rows) {
    const web = await drive(WebSlider, press, row);
    const native = await drive(NativeSlider, step, row);
    if (native.join() !== web.join()) differ.push(`${JSON.stringify([row.start, row.keys])}: ${native.join(' ')} | web ${web.join(' ')}`);
  }
  return differ;
}

describe('Slider (native) moves the end the web moves, and the focus with it', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    adjustable.clear();
  });

  describe.each(Object.entries(HOSTS))('under a host that %s', (_host, host) => {
    // Every start at the two common answer times, and the first two at the others.
    it.each(Object.entries(ANSWERS))('%s', async (when, answer) => {
      const starts = when === 'at once' || when === 'after 100 ms' ? STARTS : STARTS.slice(0, 2);
      const rows = (steps: Keys[]): Row[] => starts.flatMap((start) => steps.map((keys) => ({ host, answer, start, keys })));
      expect(await differences(press, rows(KEYS))).toEqual([]);
      expect(await differences(adjust, rows(ADJUSTS))).toEqual([]);
    });
  });

  // The marks leave out both limits, so no key may reach 0 or 100.
  describe('with marks alone, at 20, 40 and 75', () => {
    const marks = [20, 40, 75].map((value) => ({ value }));
    const TEN = [RIGHT, LEFT, 'ArrowUp', 'ArrowDown', `Shift ${RIGHT}`, `Shift ${LEFT}`, 'PageUp', 'PageDown', 'Home', 'End'];
    const rows = (start: Pair | number, first: 0 | 1, key: string): Row[] => [
      { host: accepts, answer: atOnce, start: [start, null, 100, marks], keys: [first, [key, key]] },
    ];

    it.each(TEN)('one value, %s', async (key) => {
      expect(await differences(press, [20, 40, 75].flatMap((start) => rows(start, 0, key)))).toEqual([]);
    });

    it.each(TEN)('a range, from each end, %s', async (key) => {
      const starts: Pair[] = [[20, 40], [40, 75], [20, 75], [40, 40]];
      const both = starts.flatMap((start) => [...rows(start, 0, key), ...rows(start, 1, key)]);
      expect(await differences(press, both)).toEqual([]);
    });
  });

  // MUI gives the focus to the first of two equal ends, also when nothing moves.
  describe.each([0, 100])('with both ends at %s, a limit', (limit) => {
    it.each([0, 1] as const)('from end %s, in both directions', async (first) => {
      const rows = (keys: string[]): Row[] =>
        [accepts, refuses].flatMap((host) =>
          keys.map((key) => ({ host, answer: atOnce, start: [[limit, limit], 1, 100], keys: [first, [key]] })),
        );
      expect(await differences(press, rows([RIGHT, LEFT, 'PageUp', 'PageDown', 'Home', 'End']))).toEqual([]);
      expect(await differences(adjust, rows([RIGHT, LEFT]))).toEqual([]);
    });
  });
});
