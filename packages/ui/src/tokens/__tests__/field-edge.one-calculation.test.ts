import { describe, expect, it } from 'vitest';

import { blend, darken, decomposeColor, getLuminance, lighten } from '../color';
import { resolveFieldEdge, resolveFieldEdgeOnAll } from '../field-edge.core';

import { ANY_SEED } from './any-seed';

/**
 * A FIELD'S EDGE IS THE ONE IT WAS (FUT-8227).
 *
 * The edge used to be measured with a luminance and a ratio written in its own file; now the token's are asked. The
 * former formula is kept here only, and every colour of the list has to get the same edge from both.
 */
const formerLuminance = (colour: string): number => {
  const [r = 0, g = 0, b = 0] = decomposeColor(colour).values.slice(0, 3).map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const formerClears = (colour: string, grounds: readonly string[]): boolean =>
  grounds.every((ground) => {
    const [one, other] = [formerLuminance(colour), formerLuminance(ground)];
    return (Math.max(one, other) + 0.05) / (Math.min(one, other) + 0.05) >= 3;
  });

/** The colour as it shows over `ground`, opaque. */
const flat = (colour: string, ground: string): string => blend(ground, colour, decomposeColor(colour).values[3] ?? 1);

const formerEdge = (divider: string, paper: string, page: string): string => {
  const own = resolveFieldEdge(divider, paper);
  if (formerLuminance(paper) === formerLuminance(page) || formerClears(own, [paper, page])) return own;
  const seed = flat(divider, paper);
  const [seedLight, paperLight] = [formerLuminance(seed), formerLuminance(paper)];
  const darker = seedLight === paperLight ? getLuminance(paper) > 0.5 : seedLight < paperLight;
  const steps = Array.from({ length: 100 }, (_, index) => (index + 1) * 0.01);
  const walk = (darker ? [darken, lighten] : [lighten, darken]).flatMap((away) => steps.map((step) => away(seed, step)));
  return walk.find((tone) => formerClears(tone, [paper, page])) ?? own;
};

/** The surface of each mode, and the divider its theme draws. */
const MODES = {
  light: { surface: '#ffffff', divider: 'rgba(0, 0, 0, 0.12)' },
  dark: { surface: '#121212', divider: 'rgba(255, 255, 255, 0.12)' },
} as const;

describe.each(['light', 'dark'] as const)('the field edge asks the token and answers as before, %s', (mode) => {
  const { surface, divider } = MODES[mode];
  const movedOn = (paper: (seed: string) => string, page: (seed: string) => string, line: (seed: string, index: number) => string) =>
    ANY_SEED.filter((seed, index) => {
      const [drawn, card, ground] = [line(seed, index), paper(seed), page(seed)];
      return resolveFieldEdgeOnAll(drawn, [card, ground]) !== formerEdge(drawn, card, ground);
    });
  const another = (_: string, index: number): string => ANY_SEED[(index * 7 + 3) % ANY_SEED.length] ?? divider;

  it('the theme\'s divider, the mode\'s paper on any page', () => {
    expect(movedOn(() => surface, (seed) => seed, () => divider)).toEqual([]);
  });

  it('the theme\'s divider, any paper on the mode\'s page', () => {
    expect(movedOn((seed) => seed, () => surface, () => divider)).toEqual([]);
  });

  it('any divider, any paper on the mode\'s page', () => {
    expect(movedOn((seed) => seed, () => surface, another)).toEqual([]);
  });
});
