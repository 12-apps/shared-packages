import { describe, expect, it } from 'vitest';

import * as web from './AppHeader.colors';
import * as native from './AppHeader.colors.native';

/** One colour in three spellings. The channels of each are whole numbers, so no rounding hides in the pair. */
const SEEDS = [
  { hex: '#3366cc', hsl: 'hsl(220, 60%, 50%)', hsla: 'hsla(220, 60%, 50%, 0.4)' },
  { hex: '#cc3333', hsl: 'hsl(0, 60%, 50%)', hsla: 'hsla(0, 60%, 50%, 1)' },
  { hex: '#808080', hsl: 'hsl(0, 0%, 50.196%)', hsla: 'hsla(0, 0%, 50.196%, 1)' },
];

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

  it('keeps a seed it cannot read', () => {
    expect(highlightOf('var(--brand)')).toBe('var(--brand)');
    expect(highlightOf('hsl(220 60% 50%)')).toBe('hsl(220 60% 50%)');
  });
});
