import { describe, expect, it } from 'vitest';

import { contrastRatio, DEFAULT_SURFACES, hslToHex, readableInk, rgbToHsl } from '../brand-palette';

/**
 * A BRAND'S INK IS THE ONE IT WAS (FUT-8227).
 *
 * This package used to carry its own copy of the contrast formula; now it asks `@12-apps/ui/tokens/color`. The former
 * copy is kept here only, and a thousand seeds, the same on every run, get the same answer from both.
 */
const channelsOf = (hex: string): [number, number, number] => {
  const at = (from: number): number => Number.parseInt(hex.slice(from, from + 2), 16);
  return [at(1), at(3), at(5)];
};

const formerLuminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = channelsOf(hex).map((raw) => {
    const c = raw / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const formerRatio = (a: string, b: string): number => {
  const [one, other] = [formerLuminance(a), formerLuminance(b)];
  return (Math.max(one, other) + 0.05) / (Math.min(one, other) + 0.05);
};

const formerInk = (seed: string, surface: string, min: number): string => {
  if (formerRatio(seed, surface) >= min) return seed;
  const { h, s, l } = rgbToHsl(channelsOf(seed));
  const darken = formerLuminance(surface) > 0.5;
  for (let step = 1; step <= 100; step += 1) {
    const next = l + (darken ? -1 : 1) * step * 0.01;
    if (next < 0 || next > 1) break;
    const candidate = hslToHex(h, s, next);
    if (formerRatio(candidate, surface) >= min) return candidate;
  }
  return darken ? '#000000' : '#FFFFFF';
};

/** A thousand colours over the whole cube, from a fixed seed. */
const SEEDS = Array.from({ length: 1000 }).reduce<number[]>(
  (all) => [...all, ((all.at(-1) ?? 0) * 1664525 + 1013904223) % 2 ** 32],
  [20261229],
).map((state) => `#${Math.floor(state / 2 ** 8).toString(16).padStart(6, '0')}`);
const otherThan = (index: number): string => SEEDS[(index * 7 + 3) % SEEDS.length] ?? '#ffffff';

describe('the brand palette asks the token and answers as before', () => {
  it.each(['light', 'dark'] as const)('any seed on the default %s surface', (mode) => {
    const surface = DEFAULT_SURFACES[mode];
    expect(SEEDS.filter((seed) => contrastRatio(seed, surface) !== formerRatio(seed, surface))).toEqual([]);
    expect(SEEDS.filter((seed) => readableInk(seed, surface) !== formerInk(seed, surface, 4.5))).toEqual([]);
  });

  it.each([3, 4.5, 7])('any seed on any other surface, held at %d:1', (min) => {
    const moved = SEEDS.filter((seed, index) => {
      const surface = otherThan(index);
      return contrastRatio(seed, surface) !== formerRatio(seed, surface) || readableInk(seed, surface, min) !== formerInk(seed, surface, min);
    });
    expect(moved).toEqual([]);
  });
});
