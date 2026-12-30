import { describe, expect, it } from 'vitest';

import { accessibleAccent, contrastRatio } from '../lib/report-surface';

/**
 * THE REPORTS' CONTRAST IS THE ONE IT WAS (FUT-8227).
 *
 * This package used to carry its own copy of the formula; now it asks `@12-apps/ui/tokens/color`. The former copy is
 * kept here only, and a thousand colours, the same on every run, get the same answer from both.
 */
const channelsOf = (hex: string): number[] => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

const formerLuminance = (channels: readonly number[]): number => {
  const [r = 0, g = 0, b = 0] = channels.map((raw) => {
    const c = raw / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const formerRatio = (a: readonly number[], b: readonly number[]): number => {
  const [one, other] = [formerLuminance(a), formerLuminance(b)];
  return (Math.max(one, other) + 0.05) / (Math.min(one, other) + 0.05);
};

const formerAccent = (accent: string, ground: string): string => {
  const reads = (channels: readonly number[]): boolean => formerRatio(channels, channelsOf(ground)) >= 4.5;
  if (reads(channelsOf(accent))) return accent;
  // Multiplied one step at a time, as the walk does: a power would round differently.
  const steps = Array.from({ length: 40 }, (_, step) =>
    channelsOf(accent).map((value) => Array.from({ length: step + 1 }).reduce<number>((shade) => shade * 0.94, value)),
  );
  return `rgb(${(steps.map((shade) => shade.map(Math.round)).find(reads) ?? [0, 0, 0]).join(', ')})`;
};

/** A thousand colours over the whole cube, from a fixed seed. */
const colours = (): string[] => Array.from({ length: 1000 }).reduce<number[]>(
  (all) => [...all, ((all.at(-1) ?? 0) * 1664525 + 1013904223) % 2 ** 32],
  [20261229],
).map((state) => `#${Math.floor(state / 2 ** 8).toString(16).padStart(6, '0')}`);

/** Each colour with another one of the list. */
const pairs = (): [string, string][] => colours().map((colour, index, all): [string, string] => [colour, all[(index * 7 + 3) % all.length] ?? '#ffffff']);

const GROUNDS = { light: ['#ffffff', '#f5f5f5'], dark: ['#121212', '#1e1e1e'] } as const;

describe.each(['light', 'dark'] as const)('the reports ask the token and answer as before, %s', (mode) => {
  it.each(GROUNDS[mode])('any colour on %s, to the last digit', (ground) => {
    const moved = colours().filter((colour) => contrastRatio(colour, ground) !== formerRatio(channelsOf(colour), channelsOf(ground)));
    expect(moved).toEqual([]);
  });

  it.each(GROUNDS[mode])('any accent as text on %s', (ground) => {
    expect(colours().filter((accent) => accessibleAccent(accent, ground) !== formerAccent(accent, ground))).toEqual([]);
  });
});

describe('any colour on any other', () => {
  it('has the ratio it had', () => {
    const moved = pairs().filter(([ink, ground]) => contrastRatio(ink, ground) !== formerRatio(channelsOf(ink), channelsOf(ground)));
    expect(moved).toEqual([]);
  });

  it('is 1 where one of the two cannot be read', () => {
    expect([contrastRatio('tomato', '#ffffff'), contrastRatio('#ffffff', 'var(--x)')]).toEqual([1, 1]);
  });
});
