/** What a Badge is painted in, and that the web and the native read it from the one place (FUT-8232). */
import { createTheme, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import type { BadgeVariant } from '../Badge.base';
import { badgeBoxStyle, badgeTextStyle } from '../Badge.look.native';
import { GLOW, HOVER_SCALE } from '../Badge.metrics';
import { badgeColours } from '../Badge.paint';
import { badgeStyles } from '../Badge.styles';
import { chipColours, type ChipTheme } from '../../Chip/Chip.paint';
import { COLOURS, lowest, SETTINGS, themeAt } from '../../Chip/__tests__/chip-outlined-ink.cases';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
// `.js`, spelled out: under the native lane `./brand-palette` finds its `.native` file, which names itself and comes back empty.
import { solveBrandPalette } from '../../../../tokens/brand-palette.js';
import { inkOn, isTranslucent } from '../../../../tokens/hold-contrast';
import { roleHalo, roleWash } from '../../../../tokens/role-paint';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';

const VARIANTS: readonly BadgeVariant[] = ['default', 'dot', 'count', 'gradient', 'glass', 'outline', 'secondary', 'destructive', 'success', 'warning'];
const SEEDS = ['#ec54c0', '#fdf3d8', '#000000'];

/** `asked`, or what the better of pure white and black gives there: no ink reads higher. */
const reachable = (asked: number, grounds: readonly string[]): number => Math.min(asked, Math.max(lowest('#ffffff', grounds), lowest('#000000', grounds)));

/** A theme as a part reads it: the `Box` it is in, where it is in one, comes with it. */
type Placed = UiTheme & Pick<ChipTheme, 'paintedOn'>;

/** `theme` as a part inside a `Box` filled with `fill` reads it. */
const inside = (theme: UiTheme, fill: string): Placed => ({ ...theme, paintedOn: { grounds: [], typedOn: [], fill: [fill] } });

const colours = (theme: Placed, variant: BadgeVariant, color: (typeof COLOURS)[number]) => badgeColours(theme, variant, color, theme.palette.neutral);

/** The theme the provider makes of `theme` for the web. Dear to build, so each theme is built once. */
const provided = (theme: UiTheme): Theme => createTheme(muiThemeOptionsFrom(theme));

/** The chip the web draws out of a {@link provided} theme. */
const web = (theme: Theme, look: Parameters<typeof badgeStyles>[1]): Record<string, string | undefined> =>
  (badgeStyles(theme, look) as Record<string, Record<string, string>>)['& .MuiBadge-badge'] ?? {};

describe.each(SETTINGS)('a Badge, %s, words at %s and line at %s', (mode, text, nonText) => {
  const plain = themeAt(mode, [text, nonText]);
  const solved = (primary: string): UiTheme => createUiTheme({ brandPalette: solveBrandPalette({ mode, primary, contrast: { text, nonText } }) });
  const THEMES: readonly [string, UiTheme][] = [
    ['the default theme', plain],
    ['the default brand, solved', solved(plain.palette.primary.main)],
    ...SEEDS.flatMap((seed): [string, UiTheme][] => [[`${seed} typed`, themeAt(mode, [text, nonText], seed)], [`${seed} solved`, solved(seed)]]),
  ];
  const plainWeb = provided(plain);
  /** Every theme on the page and in a `Box` filled with each role, as native reads it and as the web does. */
  const PLACED = THEMES.flatMap(([name, theme]) => {
    const mui = provided(theme);
    const places: [string, Placed][] = [['the page', theme], ...COLOURS.map((role): [string, Placed] => [`a ${role} Box`, inside(theme, theme.palette[role].main)])];
    return places.map(([place, here]) => ({ at: `${name}, ${place}`, here, onWeb: { ...mui, paintedOn: here.paintedOn } as Theme }));
  });

  it.each(VARIANTS)('%s reads in every colour on the ground it paints, on the page and inside a filled Box', (variant) => {
    for (const { at, here } of PLACED) {
      for (const color of COLOURS) {
        const { ground, end, words } = colours(here, variant, color);
        const stops = end ? [ground, end] : [ground];
        expect(stops.some(isTranslucent), `${at}, ${color}: an opaque ground`).toBe(false);
        expect(lowest(words, stops), `${at}, ${color}: ${words} on ${stops.join()}`).toBeGreaterThanOrEqual(reachable(text, stops));
      }
    }
  });

  it('lays a tint over the card, so what a badge hangs over never shows under its words', () => {
    const { paper } = plain.palette.background;
    for (const variant of ['glass', 'secondary'] as const) {
      const tint = roleWash(plain.palette.danger, 0.14);
      expect(isTranslucent(tint)).toBe(true);
      expect(colours(plain, variant, 'danger').ground).toBe(inkOn(tint, paper));
    }
  });

  it('draws a tinted badge inside a line that stands out from what is around it', () => {
    const fill = plain.palette.primary.main;
    for (const variant of ['glass', 'secondary'] as const) {
      for (const color of COLOURS) {
        for (const [where, here, around] of [['on the card', plain, plain.palette.background.paper], ['in a Box', inside(plain, fill), fill]] as const) {
          const { ground, line } = colours(here, variant, color);
          expect(line, `${variant} ${color} ${where}`).toBeDefined();
          expect(lowest(line ?? ground, [around]), `${variant} ${color} ${where}`).toBeGreaterThanOrEqual(reachable(nonText, [around]));
          const chip = chipColours(here, { variant: 'soft', color }, 'rest', { ...plain.palette.neutral, ink: undefined });
          expect(line, `${variant} ${color} ${where}`).toBe(chip.edge ?? chip.mark);
        }
      }
    }
  });

  it('keeps the outline the theme gives a fill the page swallows, and draws none round any other', () => {
    const lines = new Set<string | undefined>();
    for (const { at, here } of PLACED) {
      for (const color of COLOURS) {
        const { line } = colours(here, 'default', color);
        expect(line, `${at}, ${color}`).toBe(chipColours(here, { variant: 'filled', color }, 'rest', { ...here.palette.neutral, ink: undefined }).edge);
        lines.add(line);
      }
    }
    expect(lines.has(undefined)).toBe(true);
    expect(lines.size).toBeGreaterThan(1);
  });

  it('gives an outline badge the card for its ground, and the fill of the Box it is in', () => {
    for (const color of COLOURS) {
      const { ground, line } = colours(plain, 'outline', color);
      expect(ground).toBe(plain.palette.background.paper);
      expect(lowest(line ?? ground, [ground]), color).toBeGreaterThanOrEqual(reachable(nonText, [ground]));
      const fill = plain.palette.primary.main;
      const boxed = colours(inside(plain, fill), 'outline', color);
      expect(boxed.ground).toBe(fill);
      expect(lowest(boxed.line ?? fill, [fill]), `${color} in a Box`).toBeGreaterThanOrEqual(reachable(nonText, [fill]));
    }
  });

  it('paints destructive, success and warning as their signal, whatever colour is asked', () => {
    for (const [variant, signal] of [['destructive', 'danger'], ['success', 'success'], ['warning', 'warning']] as const) {
      expect(colours(plain, variant, 'info')).toEqual(colours(plain, 'default', signal));
      expect(colours(plain, variant, 'info').ground).toBe(plain.palette[signal].main);
    }
  });

  it('fills a neutral badge with the grey it is given, and leaves a neutral Chip its own ground', () => {
    const grey = plain.palette.neutral;
    expect(chipColours(plain, { variant: 'filled', color: 'neutral' }, 'rest').ground).toBe(plain.palette.action.selected);
    expect(colours(plain, 'default', 'neutral').ground).toBe(grey.main);
    expect(chipColours(plain, { variant: 'filled', color: 'neutral' }, 'rest').ground).toBe(plain.palette.action.selected);
    expect(colours(plain, 'default', 'primary').ground).toBe(plain.palette.primary.main);
  });

  it('runs a gradient to the shade its words are held on too, and no other variant', () => {
    for (const color of COLOURS) {
      const { ground, end, words } = colours(plain, 'gradient', color);
      const pressed = chipColours(plain, { variant: 'filled', color }, 'pressed', plain.palette.neutral);
      if (pressed.words === words) expect(end, color).toBe(pressed.ground);
      else expect(end, color).toBeUndefined();
      expect(ground, color).toBe(colours(plain, 'default', color).ground);
      expect(colours(plain, 'default', color).end, color).toBeUndefined();
    }
  });

  it('draws the same colours on the web and on native, each as the one function says', () => {
    const wrong: string[] = [];
    for (const { at, here, onWeb } of PLACED) {
      const ring = here.palette.background.paper;
      for (const variant of VARIANTS) {
        for (const color of COLOURS) {
          const { ground, end, words, line } = colours(here, variant, color);
          const css = web(onWeb, { variant, color });
          const box = badgeBoxStyle(here, { variant, size: 'md', color, glow: false });
          const run = end ? `linear-gradient(135deg, ${ground} 0%, ${end} 100%)` : ground;
          const pairs: [string, unknown, unknown][] = [
            ['web words', css.color, words],
            ['web ground', css.backgroundColor, ground],
            ['web run', css.background, variant === 'gradient' ? run : undefined],
            ['web line', css.borderColor, line],
            ['web ring', css.border, `0.125rem solid ${ring}`],
            ['native words', badgeTextStyle(here, variant, 'md', color).color, words],
            ['native ground', box.backgroundColor, ground],
            ['native line', box.borderColor, line ?? ring],
          ];
          for (const [what, drawn, asked] of pairs) if (drawn !== asked) wrong.push(`${at}, ${variant} ${color}: ${what} ${String(drawn)}, not ${String(asked)}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('keeps the width of each line: a hairline round a tint, two round an outline, the ring of the card round the rest', () => {
    const width = (variant: BadgeVariant) => [web(plainWeb, { variant }).borderWidth, badgeBoxStyle(plain, { variant, size: 'md', color: 'primary', glow: false }).borderWidth];
    expect(width('glass')).toEqual([1, 1]);
    expect(width('secondary')).toEqual([1, 1]);
    expect(width('outline')).toEqual(['0.125rem', 2]);
    expect(width('default')).toEqual([undefined, 2]);
    expect(width('dot')).toEqual([undefined, 2]);
  });

  it('grows under the pointer with no `transform`, which MUI holds a badge on its anchor with', () => {
    for (const variant of VARIANTS) {
      const hover = web(plainWeb, { variant, glow: true, pulse: true })['&:not(.MuiBadge-dot):hover'] as unknown as Record<string, unknown>;
      expect(hover, variant).toMatchObject({ scale: String(HOVER_SCALE) });
      expect(hover, variant).not.toHaveProperty('transform');
    }
  });

  it('sweeps a shimmer over the ground the variant paints, never over another', () => {
    for (const variant of VARIANTS) {
      for (const color of COLOURS) {
        const { ground, end } = colours(plain, variant, color);
        const css = web(plainWeb, { variant, color, shimmer: true }) as unknown as { background: string; '&::after': { background: string } };
        expect(css.background, `${variant} ${color}`).toBe(end ? `linear-gradient(135deg, ${ground} 0%, ${end} 100%)` : ground);
        expect(css['&::after'].background).toMatch(/^linear-gradient\(90deg, transparent, .+, transparent\)$/u);
      }
    }
  });

  it('glows in the colour of its role and leaves its own colours as they are', () => {
    for (const color of COLOURS) {
      const role = color === 'neutral' ? plain.palette.neutral : plain.palette[color];
      const css = web(plainWeb, { variant: 'default', color, glow: true }) as unknown as { boxShadow: string; filter?: string; '&:hover': { boxShadow: string } };
      expect(css.boxShadow, color).toContain(roleHalo(role, GLOW.alpha));
      expect(css['&:hover'].boxShadow, color).toContain(roleHalo(role, GLOW.hoverAlpha));
      expect(css.filter, color).toBeUndefined();
      expect(web(plainWeb, { variant: 'default', color, glow: true, pulse: true }).filter, color).toBeUndefined();
      expect(badgeBoxStyle(plain, { variant: 'default', size: 'md', color, glow: true }).boxShadow, color).toBe(`0 0 ${GLOW.blur}px ${GLOW.spread}px ${roleHalo(role, GLOW.alpha)}`);
    }
  });
});
