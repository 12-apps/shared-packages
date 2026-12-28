import { describe, expect, it } from 'vitest';

import * as web from './AppHeader.colors';
import { commaHsl } from './AppHeader.colors.core';
import * as native from './AppHeader.colors.native';

/** One colour in three spellings. The channels of each are whole numbers, so no rounding hides in the pair. */
const SEEDS = [
  { hex: '#3366cc', hsl: 'hsl(220, 60%, 50%)', hsla: 'hsla(220, 60%, 50%, 0.4)' },
  { hex: '#cc3333', hsl: 'hsl(0, 60%, 50%)', hsla: 'hsla(0, 60%, 50%, 1)' },
  { hex: '#808080', hsl: 'hsl(0, 0%, 50.196%)', hsla: 'hsla(0, 0%, 50.196%, 1)' },
];

/** The same colours as CSS also writes them, each with its hex. */
const SPELLED = [
  ['hsl(220 60% 50%)', '#3366cc'],
  ['hsla(220 60% 50% / 0.4)', '#3366cc'],
  ['hsl(220 60% 50% / 40%)', '#3366cc'],
  ['hsl(220 60% 50%/.4)', '#3366cc'],
  ['HSL( 220deg 60 50 )', '#3366cc'],
  ['hsl(-140 60% 50%)', '#3366cc'],
  ['hsl(580 60% 50%)', '#3366cc'],
  ['hsl(0.5turn 60% 50%)', '#33cccc'],
  ['hsl(-.5turn 60% 50%)', '#33cccc'],
  ['hsl(200grad 60% 50%)', '#33cccc'],
  ['hsl(3.14159265rad 60% 50%)', '#33cccc'],
  ['hsl(-140, 60%, 50%)', '#3366cc'],
  ['hsla(220deg, 60%, 50%, 0.4)', '#3366cc'],
  ['hsl(0.5turn, 60%, 50%)', '#33cccc'],
  // Past the ends of a channel, which is drawn at the end.
  ['hsl(220 160% 50%)', '#0055ff'],
  ['hsl(220 100.4 50)', '#0055ff'],
  ['hsla(220 160% 50% / 40%)', '#0055ff'],
  ['hsl(-140deg 160% 50%)', '#0055ff'],
  ['hsl(0.5turn 160% 50%)', '#00ffff'],
  ['hsl(0.5turn, 160%, 50%)', '#00ffff'],
  ['hsl(-140, 160%, 50%)', '#0055ff'],
  ['hsl(220, 160%, 50%)', '#0055ff'],
  ['hsla(220, 160%, 50%, 0.4)', '#0055ff'],
  ['hsl(220, 60%, 140%)', '#ffffff'],
  ['hsla(220, 160%, 50%, 40%)', '#0055ff'],
  ['hsl(220 60% 140%)', '#ffffff'],
  ['hsl(220 -10% 50%)', '#808080'],
  ['hsl(220 60% -10%)', '#000000'],
] as const;

describe.each([
  ['web', web],
  ['native', native],
])('the brand highlight, %s', (_build, { brandGradient, highlightOf }) => {
  it.each(SEEDS)('is the same for $hsl, its hsla() and $hex', ({ hex, hsl, hsla }) => {
    const highlight = highlightOf(hex);
    expect(highlight).not.toBe(hex);
    expect(highlightOf(hsl)).toBe(highlight);
    expect(highlightOf(hsla)).toBe(highlight);
    expect(brandGradient(hsl)).toBe(`linear-gradient(135deg, ${hsl} 0%, ${highlight} 100%)`);
  });

  it.each(SPELLED)('is the same for %s and %s', (spelled, hex) => {
    expect(highlightOf(spelled)).toBe(highlightOf(hex));
    expect(brandGradient(spelled)).toBe(`linear-gradient(135deg, ${commaHsl(spelled)} 0%, ${highlightOf(hex)} 100%)`);
  });

  it('starts at the colour a device paints, past the ends of a channel too', () => {
    expect(brandGradient('hsl(220 160% 50%)')).toContain('(135deg, hsl(220, 100%, 50%) 0%');
    expect(brandGradient('hsl(220, 160%, 50%)')).toContain('(135deg, hsl(220, 100%, 50%) 0%');
  });

  it.each(['var(--brand)', 'hsl(220 60%)', 'hsl(220 60% 50% 0.4)', 'hsl(220 60%, 50%)', 'hsl(1turns 60% 50%)', 'hsl(red 60% 50%)'])(
    'keeps %s, which it cannot read',
    (seed) => {
      expect(highlightOf(seed)).toBe(seed);
    },
  );
});

describe('the comma spelling', () => {
  it.each([
    ['hsl(220 60% 50%)', 'hsl(220, 60%, 50%)'],
    ['hsla(-0.25turn 60% 50% / 40%)', 'hsla(270, 60%, 50%, 0.4)'],
    ['hsl(0.5TURN 60% 50%)', 'hsl(180, 60%, 50%)'],
    ['hsl(0.0000000001turn 60% 50%)', 'hsl(0, 60%, 50%)'],
    ['hsla(-90, 60%, 50%, .4)', 'hsla(270, 60%, 50%, 0.4)'],
    ['hsla(220, 60%, 50%, 40%)', 'hsla(220, 60%, 50%, 0.4)'],
    ['hsl(220 160% 140%)', 'hsl(220, 100%, 100%)'],
    ['hsl(220 -10% -10%)', 'hsl(220, 0%, 0%)'],
    ['hsl(220, 160%, 50%)', 'hsl(220, 100%, 50%)'],
    ['hsla(580, 60%, 100.5%, .4)', 'hsla(220, 60%, 100%, 0.4)'],
  ])('of %s is %s', (spelled, comma) => {
    expect(commaHsl(spelled)).toBe(comma);
  });

  it.each(['hsl(220, 60%, 50%)', 'hsla(220,60%,50%,.4)', 'hsl(580, 60%, 50%)', 'hsl(220, 100%, 0%)', 'hsl(-140, -10%, 50%)', '#3366cc', 'rgb(1 2 3)', 'tomate'])(
    'leaves %s as it is',
    (color) => {
      expect(commaHsl(color)).toBe(color);
    },
  );
});
