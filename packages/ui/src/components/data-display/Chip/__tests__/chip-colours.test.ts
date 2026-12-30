import { describe, expect, it } from 'vitest';

import { COLOURS, groundsOf, lowest, SETTINGS, themeAt } from './chip-outlined-ink.cases';
import { type ChipLook, chipColours } from '../Chip.paint';
import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { solidRole } from '../../../../tokens/palette-role';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { ANY_SEED, FEW_SEEDS } from '../../../../tokens/__tests__/any-seed';

/** On `#2c863d` white reads 4.581 and black 4.585: where neither reaches the number asked, either answers. */
const TIE = 0.01;
/** `asked`, or the better of pure white and black where neither reaches it. */
const reachable = (asked: number, grounds: readonly string[]): number => {
  const best = Math.max(lowest('#ffffff', grounds), lowest('#000000', grounds));
  return best >= asked ? asked : best - TIE;
};

/** The named colours and every fourth drawn one: all 1000 take 12 s a case. */
const SEEDS = ANY_SEED.filter((_seed, at) => at < FEW_SEEDS.length || at % 4 === 0);
const VARIANTS = ['filled', 'soft', 'outlined'] as const;
const LOOKS: readonly Omit<ChipLook, 'color'>[] = [...VARIANTS.map((variant) => ({ variant })), { variant: 'outlined', selected: true }];

/** The table both renderers paint from, in every state, with no page drawn: the rendered cases prove the wiring. */
describe.each(SETTINGS)('the colours of a chip, %s, words at %s and marks at %s', (mode, text, nonText) => {
  const reads = (theme: UiTheme, look: ChipLook, name: string): void => {
    for (const state of ['rest', 'pressed'] as const) {
      const { ground, words, mark } = chipColours(theme, look, state);
      const grounds = groundsOf(theme, ground);
      const what = `${name} ${JSON.stringify(look)} ${state}`;
      expect(lowest(words, grounds), `${what} words`).toBeGreaterThanOrEqual(reachable(text, grounds));
      expect(lowest(mark, grounds), `${what} mark`).toBeGreaterThanOrEqual(reachable(nonText, grounds));
    }
  };

  it('read in every role, at rest, held down and selected', () => {
    const theme = themeAt(mode, [text, nonText]);
    for (const color of COLOURS) for (const look of LOOKS) reads(theme, { ...look, color }, 'default');
  });

  it('read for any brand colour, typed or solved', () => {
    for (const seed of SEEDS) {
      const solved = createUiTheme({ brandPalette: solveBrandPalette({ mode, primary: seed, contrast: { text, nonText } }) });
      for (const theme of [themeAt(mode, [text, nonText], seed), solved]) for (const look of LOOKS) reads(theme, { ...look, color: 'primary' }, seed);
    }
  });

  it('draw inside a solved fill the line its theme states, and none once a host writes another main over it', () => {
    const edgeIn = (theme: UiTheme): string | undefined => chipColours(theme, { variant: 'filled', color: 'primary' }, 'rest').edge;
    const drawn = new Set<string>();
    for (const seed of SEEDS) {
      const theme = createUiTheme({ brandPalette: solveBrandPalette({ mode, primary: seed, contrast: { text, nonText } }) });
      const { primary } = theme.palette;
      const line = solidRole(theme, primary).outline ?? undefined;
      expect(edgeIn(theme), seed).toBe(line);
      drawn.add(line === undefined ? 'none' : 'line');
      expect(edgeIn({ ...theme, palette: { ...theme.palette, primary: { ...primary, main: '#7a7b7c' } } }), `${seed} written over`).toBeUndefined();
    }
    expect([...drawn].sort()).toEqual(['line', 'none']);
  });

  it("take the theme's own wash under a press where the theme's washes are translucent", () => {
    const theme = themeAt(mode, [text, nonText]);
    const { hover, focus } = theme.palette.action;
    const pressed = (look: ChipLook): string | undefined => chipColours(theme, look, 'pressed').ground;
    expect(pressed({ variant: 'soft', color: 'neutral' })).toBe(hover);
    expect(pressed({ variant: 'filled', color: 'neutral' })).toBe(focus);
    for (const color of COLOURS) expect(pressed({ variant: 'outlined', color, selected: true }), color).toBe(hover);
  });

  it('paint a filled chip in the brand exactly as typed', () => {
    for (const seed of SEEDS) {
      const theme = themeAt(mode, [text, nonText], seed);
      expect(chipColours(theme, { variant: 'filled', color: 'primary' }, 'rest').ground).toBe(theme.palette.primary.main);
    }
  });
});
