/**
 * The native Slider beside the web one.
 *
 * Each row gives both Sliders the same host and the same keys, and compares what
 * they show and which end has the focus, right after each key and after each host
 * answer. The web's result is the expected one: MUI moves the focus at the key
 * press, whatever the host does. An adjust action is one arrow key on the web.
 * Hosts that only cap, round up or answer late are in Slider.held.native.test.tsx.
 */
import { describe, expect, it, vi } from 'vitest';

import {
  accepts,
  adjust,
  ANSWERS,
  atOnce,
  differences,
  each,
  expectLikeWeb,
  LEFT,
  notingAdjust,
  press,
  RIGHT,
  runHostClock,
  type Host,
  type Pair,
  type Row,
} from './__tests__/like-web.fixture';
import { Slider } from './Slider.native';

vi.mock('react-native', async (importOriginal) => notingAdjust(await importOriginal<typeof import('react-native')>()));

const nearest = (grid: number): Host => each((value) => Math.round(value / grid) * grid);
const lowDown = (gap: number): Host => ([low, high]) => (high - low < gap ? [Math.max(0, high - gap), high] : [low, high]);
const highUp = (gap: number): Host => ([low, high]) => (high - low < gap ? [low, low + gap] : [low, high]);
const refuses: Host = (_next, shown) => [...shown];
const HOSTS: Record<string, Host> = {
  refuses,
  'never answers': () => null,
  'rounds to the nearest 25': nearest(25),
  'rounds to the nearest 50': nearest(50),
  'rounds to the nearest 5000': nearest(5000),
  'keeps the ends 20 apart, lowering the low one': lowDown(20),
  'keeps the ends 20 apart, raising the high one': highUp(20),
  'keeps the ends 30 apart, lowering the low one': lowDown(30),
  'keeps the ends 30 apart, raising the high one': highUp(30),
};

describe('Slider (native) moves the end the web moves, and the focus with it', () => {
  runHostClock();

  describe.each(Object.entries(HOSTS))('under a host that %s', (_host, host) => {
    it.each(Object.keys(ANSWERS))('%s', async (when) => {
      await expectLikeWeb(Slider, host, when);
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
      expect(await differences(Slider, press, [20, 40, 75].flatMap((start) => rows(start, 0, key)))).toEqual([]);
    });

    it.each(TEN)('a range, from each end, %s', async (key) => {
      const starts: Pair[] = [[20, 40], [40, 75], [20, 75], [40, 40]];
      const both = starts.flatMap((start) => [...rows(start, 0, key), ...rows(start, 1, key)]);
      expect(await differences(Slider, press, both)).toEqual([]);
    });
  });

  // MUI gives the focus to the first of two equal ends, also when nothing moves.
  describe.each([0, 100])('with both ends at %s, a limit', (limit) => {
    it.each([0, 1] as const)('from end %s, in both directions', async (first) => {
      const rows = (keys: string[]): Row[] =>
        [accepts, refuses].flatMap((host) =>
          keys.map((key) => ({ host, answer: atOnce, start: [[limit, limit], 1, 100], keys: [first, [key]] })),
        );
      expect(await differences(Slider, press, rows([RIGHT, LEFT, 'PageUp', 'PageDown', 'Home', 'End']))).toEqual([]);
      expect(await differences(Slider, adjust, rows([RIGHT, LEFT]))).toEqual([]);
    });
  });
});
