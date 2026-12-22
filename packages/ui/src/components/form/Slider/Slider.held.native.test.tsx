/**
 * The end a person holds, on the native Slider beside the web one.
 *
 * Each row gives both Sliders the same host and the same keys, and compares what
 * they show and which end has the focus after each host answer. The web's result
 * is the expected one: MUI moves the focus at the key press, whatever the host does.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { flushSync } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Slider as NativeSlider } from './Slider.native';

/** By its full file name: in this lane `./Slider` is the native one. */
const { Slider: WebSlider } = await vi.importActual<typeof import('./Slider')>('./Slider.tsx');

type Pair = [number, number];
type Correct = (value: number) => number;

/** What a host makes of each value it is handed. */
const CORRECTIONS: Record<string, Correct> = {
  accepts: (value) => value,
  'rounds up to 5': (value) => Math.min(100, Math.ceil(value / 5) * 5),
  'rounds to the nearest 5': (value) => Math.round(value / 5) * 5,
  'caps at 42': (value) => Math.min(42, value),
  'caps at 80': (value) => Math.min(80, value),
};
/** The host's delay, and the time between two quick keys, on the tests' fake clock. */
const DELAY = 100;
const GAP = 30;
/** When it puts the answer on the screen. */
const ANSWERS: Record<string, (apply: () => void) => void> = {
  'at once': (apply) => apply(),
  'inside the call': (apply) => flushSync(apply),
  // eslint-disable-next-line test-flakiness/no-unconditional-wait -- the host's own delay, on a fake clock
  'after a timer': (apply) => void setTimeout(apply, DELAY),
  'after a promise': (apply) => void Promise.resolve().then(apply),
  'in a transition': (apply) => React.startTransition(apply),
};

const RIGHT = 'ArrowRight';
const LEFT = 'ArrowLeft';
/** Keys pressed on `first`; `+` joins keys pressed before a slow host answers the first. */
const KEYS: Array<[first: 0 | 1, keys: string[]]> = [
  [0, [RIGHT, RIGHT, RIGHT, RIGHT]],
  [0, ['End', LEFT, LEFT]],
  [0, ['PageUp', LEFT, 'PageDown']],
  [0, [`${RIGHT}+Shift ${RIGHT}`, 'PageUp']],
  [0, [`End+${LEFT}+${LEFT}`, LEFT]],
  [1, [LEFT, LEFT, LEFT, LEFT]],
  [1, ['Home', RIGHT, RIGHT]],
  [1, ['PageDown', RIGHT, 'PageUp']],
  [1, [`${LEFT}+Home`, RIGHT]],
  [1, [`PageDown+${LEFT}+${LEFT}`, LEFT]],
];
/** Where the range starts, and its step. */
const STARTS: Array<[start: Pair, step: number]> = [
  [[41, 41], 1],
  [[40, 45], 3],
  [[44, 45], 2],
  [[40, 60], 1],
];

const ends = (): HTMLElement[] => screen.getAllByRole('slider', { hidden: true });
/** The end in use: the one with the focus, or `first` before any has it. */
const endInUse = (first: number): number => {
  const focused = ends().findIndex((end) => end === document.activeElement);
  return focused < 0 ? first : focused;
};
const press = (first: number, key: string, shiftKey = false): void =>
  void fireEvent.keyDown(ends()[endInUse(first)] as HTMLElement, { key, shiftKey });
const values = (): string => ends().map((end) => end.getAttribute('aria-valuenow')).join(',');

interface Row {
  correct: Correct;
  answer: (apply: () => void) => void;
  start: Pair;
  step: number;
  first: number;
  keys: string[];
}

const wait = (): Promise<unknown> => act(() => vi.advanceTimersByTimeAsync(GAP));

/** What a person sees after each answer: the values, and the end that has the focus. */
async function drive(Slider: React.ElementType, { correct, answer, start, step, first, keys }: Row): Promise<string[]> {
  const Host = (): React.JSX.Element => {
    const [value, setValue] = React.useState<Pair>(start);
    return (
      <Slider
        value={value}
        step={step}
        getAriaLabel={(index: number) => `Ponta ${index}`}
        onChange={(_event: unknown, [low, high]: Pair) => answer(() => setValue([correct(low), correct(high)]))}
      />
    );
  };
  render(<Host />);
  const seen: string[] = [];
  for (const together of keys) {
    const before: string[] = [];
    for (const pressed of together.split('+')) {
      before.push(values());
      press(first, pressed.replace('Shift ', ''), pressed.startsWith('Shift '));
      await wait();
    }
    // One answer at a time, so each is drawn before the next.
    for (let passed = 0; passed < DELAY; passed += GAP) await wait();
    // A step whose answer changes nothing was refused: there the native focus stays, on purpose.
    seen.push(values() === before.at(-1) ? values() : `${values()} f${endInUse(first)}`);
  }
  cleanup();
  return seen;
}

describe('Slider (native) moves the end the web moves', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe.each(Object.keys(CORRECTIONS))('under a host that %s', (correction) => {
    it.each(Object.keys(ANSWERS))('%s', async (when) => {
      const differ: string[] = [];
      for (const [start, step] of STARTS) for (const [first, keys] of KEYS) {
        const row = { correct: CORRECTIONS[correction] as Correct, answer: ANSWERS[when] as Row['answer'], start, step, first, keys };
        const web = await drive(WebSlider, row);
        const native = await drive(NativeSlider, row);
        if (native.join() !== web.join()) differ.push(`[${start}] step ${step} f${first} ${keys.join(', ')}: ${native.join(' ')} | web ${web.join(' ')}`);
      }
      expect(differ).toEqual([]);
    });
  });

  it('moves the end that has the focus once a step has gone a second with no answer', () => {
    const asked = vi.fn();
    render(<NativeSlider value={[40, 45]} onChange={(_event, next) => asked(next)} />);
    press(0, 'PageUp');
    expect(asked).toHaveBeenLastCalledWith([45, 50]);
    vi.advanceTimersByTime(1001);
    press(0, RIGHT);
    expect(asked).toHaveBeenLastCalledWith([41, 45]);
  });
});
