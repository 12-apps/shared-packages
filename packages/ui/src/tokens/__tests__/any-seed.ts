import { describe, expect, it } from 'vitest';

import { exactSeen } from './measure';

/**
 * WHATEVER COLOUR A HOST TYPES, THE CONTRAST ITS THEME DECLARES HOLDS (FUT-8230).
 *
 * One list of brand colours, the same on every run, at three declared numbers by day and by night. A family proves
 * itself on it in one call of {@link heldForAnySeed}: it says which inks it draws for a seed and what lies under them.
 */

/** Colours that broke a calculation before, the two ends, a grey and a pale one. */
const NAMED = ['#808080', '#ec54c0', '#d650d5', '#d11703', '#885ff6', '#000000', '#ffffff', '#fdf3d8'];

/** `count` colours spread over the whole cube by a fixed seed: a failure names one that anybody can draw again. */
const spread = (count: number): string[] => {
  const after = (state: number): number => (state * 1664525 + 1013904223) >>> 0;
  const states = Array.from({ length: count * 3 }).reduce<number[]>((all) => [...all, after(all.at(-1) ?? 20261228)], []);
  const channels = states.map((state) => Math.floor((state / 2 ** 32) * 256).toString(16).padStart(2, '0'));
  return Array.from({ length: count }, (_, i) => `#${channels.slice(i * 3, i * 3 + 3).join('')}`);
};

export const ANY_SEED: readonly string[] = [...NAMED, ...spread(1000 - NAMED.length)];
/** The few a test renders, where a thousand would be slow: the named ones and four more. */
export const FEW_SEEDS: readonly string[] = ANY_SEED.slice(0, NAMED.length + 4);

const GROUNDS = {
  light: { page: '#f8f9fa', paper: '#ffffff' },
  dark: { page: '#121212', paper: '#1e1e1e' },
} as const;

/** A theme to build for the seed: its mode, its two grounds and the numbers it declares. */
export interface Setting {
  mode: 'light' | 'dark';
  page: string;
  paper: string;
  contrast: { text: number; nonText: number };
}

const SETTINGS: readonly Setting[] = (['light', 'dark'] as const).flatMap((mode) =>
  [3, 4.5, 7].map((text) => ({ mode, ...GROUNDS[mode], contrast: { text, nonText: text === 7 ? 4.5 : 3 } })),
);

/** One ink as drawn, and every opaque colour under it. */
export interface Drawn {
  what: string;
  ink: string;
  on: readonly string[];
  /** Which of the theme's numbers it is held at: `text` unless named. */
  as?: keyof Setting['contrast'];
  /** The colour it starts from, where one that reads is drawn exactly as typed. */
  typed?: string;
}

const lowest = (ink: string, on: readonly string[]): number => Math.min(...on.map((ground) => exactSeen(ink, ground)));

/** The package also asks the ratio of luminances rounded to three decimals, as MUI reads them: up to 2% over the number a colour may still move. */
export const READS_FOR_SURE = 1.02;

/** What is wrong with `drawn`, or nothing. On grounds where even black and white miss the number, no ink may read lower than the better of the two. */
const faultOf = ({ what, ink, on, as = 'text', typed }: Drawn, { contrast }: Setting): string | undefined => {
  const asked = contrast[as];
  const read = lowest(ink, on);
  if (read < asked && read * READS_FOR_SURE < Math.max(lowest('#000000', on), lowest('#ffffff', on))) return `${what}: ${ink} reads ${read.toFixed(3)}, asked ${asked}`;
  if (typed !== undefined && ink !== typed && lowest(typed, on) >= asked * READS_FOR_SURE) return `${what}: ${typed} reads, and was drawn as ${ink}`;
  return undefined;
};

/** Holds every ink `inksOf` draws for each seed at every setting; `seeds` is the whole list unless told. */
export function heldForAnySeed(family: string, inksOf: (seed: string, setting: Setting) => readonly Drawn[], seeds: readonly string[] = ANY_SEED): void {
  describe(`${family}: any brand colour holds the contrast the theme declares (FUT-8230)`, () => {
    it.each(SETTINGS.map((setting) => [setting.mode, setting.contrast.text, setting] as const))('%s at %s', (_mode, _text, setting) => {
      const drawn = seeds.flatMap((seed) => inksOf(seed, setting).map((ink) => ({ seed, fault: faultOf(ink, setting) })));
      const faults = drawn.flatMap(({ seed, fault }) => (fault === undefined ? [] : [`${seed} ${fault}`]));
      expect(drawn.length).toBeGreaterThanOrEqual(seeds.length);
      expect({ count: faults.length, first: faults.slice(0, 5) }).toEqual({ count: 0, first: [] });
    });
  });
}
