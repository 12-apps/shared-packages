/** What a Badge is painted in, and that the web and the native read it from the one place (FUT-8232). */
import { createTheme, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import type { BadgeVariant } from '../Badge.base';
import { badgeBoxStyle, badgeTextStyle } from '../Badge.look.native';
import { GLOW, HOVER_SCALE, SHIMMER } from '../Badge.metrics';
import { badgeColours } from '../Badge.paint';
import { badgeStyles } from '../Badge.styles';
import { chipColours, type ChipTheme } from '../../Chip/Chip.paint';
import { COLOURS, lowest, SETTINGS, themeAt } from '../../Chip/__tests__/chip-outlined-ink.cases';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
// `.js`, spelled out: under the native lane `./brand-palette` finds its `.native` file, which names itself and comes back empty.
import { solveBrandPalette } from '../../../../tokens/brand-palette.js';
import { alpha, decomposeColor, emphasize } from '../../../../tokens/color';
import { inkOn, isTranslucent } from '../../../../tokens/hold-contrast';
import { roleHalo, roleWash } from '../../../../tokens/role-paint';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';

const VARIANTS: readonly BadgeVariant[] = ['default', 'dot', 'count', 'gradient', 'glass', 'outline', 'secondary', 'destructive', 'success', 'warning'];
const SEEDS = ['#ec54c0', '#fdf3d8', '#000000'];
/** So near black that its white words hold 4.5:1 under a white sheen at rest, and not in a full glow. */
const NEAR_BLACK = '#0c0c0c';

/** `asked`, or what the better of pure white and black gives there: no ink reads higher. */
const reachable = (asked: number, grounds: readonly string[]): number => Math.min(asked, Math.max(lowest('#ffffff', grounds), lowest('#000000', grounds)));

/** A theme as a part reads it: the `Box` it is in, where it is in one, comes with it. */
type Placed = UiTheme & Pick<ChipTheme, 'paintedOn' | 'grounds'>;

/** `theme` as a part inside a `Box` filled with `fill` reads it. */
const inside = (theme: UiTheme, fill: string): Placed => ({ ...theme, paintedOn: { grounds: [], typedOn: [], fill: [fill] } });

/** `color` as the browser paints it under `brightness(look)`. */
const lit = (color: string, look: number): string => `rgb(${decomposeColor(color).values.slice(0, 3).map((value) => Math.min(255, Math.round(value * look))).join()})`;

/** What a shimmer lays over the fill where it is strongest. */
const peakOf = (css: Record<string, unknown>): string => /^linear-gradient\(90deg, transparent, (.+), transparent\)$/u.exec((css['&::after'] as { background: string }).background)?.[1] ?? 'no sheen';

/** The line the theme states for a fill of `color` on the page. */
const pageLine = (theme: Placed, color: (typeof COLOURS)[number]): string | undefined => chipColours(theme, { variant: 'filled', color }, 'rest', { ...theme.palette.neutral, ink: undefined }).edge;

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
    [`${NEAR_BLACK} typed`, themeAt(mode, [text, nonText], NEAR_BLACK)],
  ];
  const plainWeb = provided(plain);
  /** Every theme on the page and, but for the near black one, in a `Box` filled with each role, as native reads it and as the web does. */
  const PLACED = THEMES.flatMap(([name, theme]) => {
    const mui = provided(theme);
    const boxes = name.startsWith(NEAR_BLACK) ? [] : COLOURS.map((role): [string, Placed] => [`a ${role} Box`, inside(theme, theme.palette[role].main)]);
    const places: [string, Placed][] = [['the page', theme], ...boxes];
    return places.map(([place, here]) => ({ at: `${name}, ${place}`, here, onWeb: { ...mui, paintedOn: here.paintedOn } as Theme }));
  });
  /** Every one of those inside a fill, and in a gradient `Card` of each role, which says its ground another way. */
  const INSIDE = PLACED.flatMap(({ at, here, onWeb }) => {
    const [fill] = here.paintedOn?.fill ?? [];
    if (!fill) return [];
    const grounds = [fill, emphasize(fill)];
    return [{ at, here, onWeb }, { at: `${at} as a gradient Card`, here: { ...here, paintedOn: undefined, grounds }, onWeb: { ...onWeb, paintedOn: undefined, grounds } as Theme }];
  });

  it.each(VARIANTS)('%s reads in every colour on the ground it paints, on the page and inside a filled Box', (variant) => {
    const wrong: string[] = [];
    for (const { at, here } of PLACED) {
      for (const color of COLOURS) {
        const { ground, end, words } = colours(here, variant, color);
        const stops = end ? [ground, end] : [ground];
        if (stops.some(isTranslucent)) wrong.push(`${at}, ${color}: a see-through ground ${stops.join()}`);
        if (lowest(words, stops) < reachable(text, stops)) wrong.push(`${at}, ${color}: ${words} on ${stops.join()} reads ${lowest(words, stops)}`);
      }
    }
    expect(wrong).toEqual([]);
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
    for (const [name, theme] of THEMES) {
      for (const color of COLOURS) {
        const { line } = colours(theme, 'default', color);
        expect(line, `${name}, ${color}`).toBe(pageLine(theme, color));
        lines.add(line);
      }
    }
    expect(lines.has(undefined)).toBe(true);
    expect(lines.size).toBeGreaterThan(1);
  });

  it('keeps the ring of the card inside a filled Box and a gradient Card, but where the outline reads better there', () => {
    const misses: string[] = [];
    const kept = new Set<string>();
    for (const { at, here, onWeb } of INSIDE) {
      const [ring, around] = [here.palette.background.paper, here.grounds ?? here.paintedOn?.fill ?? []];
      for (const variant of ['default', 'gradient', 'dot', 'count'] as const) {
        for (const color of COLOURS) {
          const outline = pageLine(here, color);
          const asked = outline && lowest(outline, around) > lowest(ring, around) ? outline : ring;
          const drawn = [web(onWeb, { variant, color }).borderColor ?? ring, badgeBoxStyle(here, { variant, size: 'md', color, glow: false }).borderColor];
          for (const line of drawn) if (line !== asked) misses.push(`${at}, ${variant} ${color}: ${String(line)} on ${around.join()}, not ${asked}`);
          if (outline) kept.add(asked === ring ? 'the ring' : 'the outline');
        }
      }
    }
    expect(misses).toEqual([]);
    expect([...kept].sort()).toEqual(['the outline', 'the ring']);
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
    const misses: string[] = [];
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
          for (const [what, drawn, asked] of pairs) if (drawn !== asked) misses.push(`${at}, ${variant} ${color}: ${what} ${String(drawn)}, not ${String(asked)}`);
        }
      }
    }
    expect(misses).toEqual([]);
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

  it('sweeps a shimmer over the ground the variant paints and under the words, which read all the way', () => {
    const misses: string[] = [];
    const sides = new Set<string>();
    for (const { at, here, onWeb } of PLACED) {
      for (const variant of VARIANTS) {
        for (const color of COLOURS) {
          const said = colours(here, variant, color);
          const filled = said.end ? [said.ground, said.end] : [said.ground];
          const css = web(onWeb, { variant, color, shimmer: true });
          const peak = peakOf(css);
          const least = Math.min(text, lowest(said.words, filled));
          const reads = (wash: string): number => lowest(said.words, filled.map((stop) => inkOn(wash, stop)));
          const on = reads(peak);
          const [white, black] = [alpha(onWeb.palette.common.white, SHIMMER.alpha), alpha('#000000', SHIMMER.alpha)];
          sides.add(peak === white ? 'white' : 'black');
          // White wherever the words allow it, black under light ones.
          if (peak !== (reads(white) >= text ? white : black)) misses.push(`${at}, ${variant} ${color}: ${peak} sweeps over ${filled.join()}`);
          if (css.background !== (said.end ? `linear-gradient(135deg, ${said.ground} 0%, ${said.end} 100%)` : said.ground)) misses.push(`${at}, ${variant} ${color}: runs over ${css.background}`);
          if (on < least) misses.push(`${at}, ${variant} ${color}: ${said.words} reads ${on} under ${peak}, not ${least}`);
        }
      }
    }
    expect(misses).toEqual([]);
    expect([...sides].sort()).toEqual(['black', 'white']);
    const layers = web(plainWeb, { variant: 'default', shimmer: true }) as unknown as { isolation: string; '&::after': { zIndex: number } };
    expect([layers.isolation, layers['&::after'].zIndex]).toEqual(['isolate', -1]);
  });

  it('glows in the colour of its role', () => {
    for (const color of COLOURS) {
      const role = color === 'neutral' ? plain.palette.neutral : plain.palette[color];
      const css = web(plainWeb, { variant: 'default', color, glow: true }) as unknown as { boxShadow: string; '&:hover': { boxShadow: string } };
      expect(css.boxShadow, color).toContain(roleHalo(role, GLOW.alpha));
      expect(css['&:hover'].boxShadow, color).toContain(roleHalo(role, GLOW.hoverAlpha));
      expect(badgeBoxStyle(plain, { variant: 'default', size: 'md', color, glow: true }).boxShadow, color).toBe(`0 0 ${GLOW.blur}px ${GLOW.spread}px ${roleHalo(role, GLOW.alpha)}`);
    }
  });

  it.each([['alone', false], ['under a shimmer', true]])('lights a glowing badge up by the whole look, or as far as its words keep the number, %s', (_name, shimmer) => {
    const looks = Array.from({ length: 11 }, (_, step) => (110 - step) / 100);
    const wrong: string[] = [];
    const factors = new Set<number>();
    const read = new Set<string>();
    for (const { at, here, onWeb } of PLACED) {
      for (const variant of VARIANTS) {
        for (const color of COLOURS) {
          const { ground, end, words } = colours(here, variant, color);
          // The light is calculated from these alone, and the same ones were read already in another place or variant.
          const pair = [words, ground, end, onWeb.palette.common.white].join();
          if (read.has(pair)) continue;
          read.add(pair);
          const css = web(onWeb, { variant, color, glow: true, shimmer });
          const stops = end ? [ground, end] : [ground];
          const fills = shimmer ? [...stops, ...stops.map((stop) => inkOn(peakOf(css), stop))] : stops;
          const reads = (look: number): number => lowest(lit(words, look), fills.map((fill) => lit(fill, look)));
          const factor = Number(/^brightness\(([\d.]+)\)$/u.exec(css.filter ?? '')?.[1]);
          factors.add(factor);
          // The brightest that reads, else the one that reads best.
          const asked = looks.find((look) => reads(look) >= text) ?? looks.reduce((best, look) => (reads(look) > reads(best) ? look : best));
          if (Math.abs(reads(factor) - reads(asked)) > 0.02 && !(reads(factor) >= text && factor >= asked - 0.01)) wrong.push(`${at}, ${variant} ${color}: ${factor} reads ${reads(factor)}, ${asked} reads ${reads(asked)}`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(factors).toContain(1.1);
    expect(factors.size).toBeGreaterThan(1);
    const both = web(plainWeb, { variant: 'default', glow: true, pulse: true });
    expect(both.filter).toBe(web(plainWeb, { variant: 'default', glow: true }).filter);
    expect(web(plainWeb, { variant: 'default', pulse: true }).filter).toBeUndefined();
  });
});

it('lights a badge that glows with no shimmer by the whole look: no sheen it does not draw is counted under its words', () => {
  const theme = provided(themeAt('light', [4.5, 3], '#1a1a1a'));
  expect(web(theme, { variant: 'default', color: 'primary', glow: true }).filter).toBe(`brightness(${GLOW.brightness})`);
  // The same badge under a shimmer has less room: without this the line above would hold whatever is counted.
  expect(web(theme, { variant: 'default', color: 'primary', glow: true, shimmer: true }).filter).not.toBe(`brightness(${GLOW.brightness})`);
});
