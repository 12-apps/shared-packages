import type { ChartProps } from './Chart.types';
import { glassOf, paneOf } from '../../../tokens/glass';
import { groundsUnder, type InkLayer, type InkTheme } from '../../../tokens/ink-for';
import { overlayAlpha, RAISED_PAPER_LIFT } from '../../../tokens/raised-paper.core';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { maybeOver, type PaintedRole, roleGradient, roleMark, roleTyped } from '../../../tokens/role-paint';
import { BLACK, WHITE } from '../../../tokens/shadow';
import { layersHere, statedMark, statedWord } from '../../../tokens/words-on-fill';

/**
 * WHAT A CHART IS DRAWN IN, for both renderers (FUT-8239).
 *
 * Everything but a colour the host brings is held on the card of its variant, and on what lies around where the card
 * lets it through. A series' own colour is data: it is drawn as it came, and only a word written in it is held.
 */

/** A theme of either renderer, as far as a chart reads it. */
export type ChartTheme = InkTheme & RendererTheme;
export type ChartLook = Pick<ChartProps, 'variant' | 'glass' | 'gradient'>;

export interface ChartAccent extends PaintedRole {
  light: string;
  dark: string;
}

/** The neon card: the web's theme may state its own. */
interface NeonInk {
  series: readonly string[];
  ground: string;
  accent: string;
}

/** What the renderers' themes name differently. */
export interface ChartPaints {
  neon: NeonInk;
  /** The role of the chart's `color`. */
  accent: ChartAccent;
  /** The roles that series take in turn. */
  roles: readonly [PaintedRole, ...PaintedRole[]];
}

const GLASS = { thin: 0.1, thick: 0.9, border: 0.1 } as const;
const GRADIENT = { angle: 135, share: 0.05 } as const;
const NEON = { quiet: 0.7, border: 0.3, grid: 0.1 } as const;
/** Shares of white over a dark card, of black over a light one: the greys recharts draws its own lines in. */
const GREY = { name: 0.5, axis: 0.4, cursor: 0.8 } as const;
/** The share of black laid under a pressed row of bars on a light card: as strong as the default bar, which makes 3 on it, lets it be. */
const BAND = 0.16;
const GLOW = 0.4;
/** The elevation of a tooltip's paper. */
const TOOLTIP_ELEVATION = 4;

/** What the card of a variant paints. */
export const chartCard = ({ palette }: ChartTheme, { variant, glass, gradient }: ChartLook, { neon, accent }: ChartPaints) => ({
  glass: glassOf(paneOf(palette.background.paper, glass ? GLASS.thin : GLASS.thick)),
  glassBorder: glassOf(paneOf(palette.divider, GLASS.border)),
  /** The ends of the run, where the card has one. */
  stops: variant === 'gradient' && gradient ? [accent.light, accent.dark].map((end) => glassOf(paneOf(end, GRADIENT.share))) : undefined,
  neon: neon.ground,
  neonBorder: glassOf(paneOf(neon.accent, NEON.border)),
  neonGrid: glassOf(paneOf(neon.accent, NEON.grid)),
});

export const gradientOf = (stops: readonly string[]): string => roleGradient(GRADIENT.angle, ...stops);

/** The light round a chart, and where its pulse ends. */
export const glowOf = (accent: PaintedRole): { full: string; lit: string; out: string } => ({ full: roleTyped(accent, 1), lit: roleTyped(accent, GLOW), out: roleTyped(accent, 0) });

/** The card's layers, the lowest first: what an ink on it is held on. */
const layersOf = (theme: ChartTheme, look: ChartLook, paints: ChartPaints): InkLayer[] => {
  const { glass, stops, neon } = chartCard(theme, look, paints);
  const lift = theme.palette.mode === 'dark' ? [RAISED_PAPER_LIFT] : [];
  switch (look.variant) {
    case 'neon':
      return [neon, ...lift];
    case 'glass':
      return [glass, ...lift];
    case 'minimal':
      return lift;
    default:
      return [stops ?? theme.palette.background.paper, ...lift];
  }
};

/** Every colour the card shows under what stands on it: what {@link chartInk} holds each ink on. */
export const cardGrounds = (theme: ChartTheme, look: ChartLook, paints: ChartPaints): string[] => groundsUnder(theme, [...layersHere(theme), ...layersOf(theme, look, paints)]);

/** White over the card, as much as `share` says. */
const white = (share: number): string => glassOf(paneOf(WHITE, share));

/** What a chart draws that is no word: its axes, the row under a press, its grid and what parts its marks. */
const linesOf = ({ palette: { background, text, divider, mode } }: ChartTheme, { neon }: ChartPaints, isNeon: boolean, mark: (ink: string) => string) => {
  const isDark = isNeon || mode === 'dark';
  /** The line through a pressed row, and a radar's value axis. */
  const cursor = mark(isDark ? white(GREY.cursor) : text.secondary);
  return {
    axis: mark(isNeon ? white(GREY.axis) : text.secondary),
    cursor,
    /** What marks a pressed row of bars. On a dark card an outline: a brand is made to read 3 there and no more, so any lighter band would hide its bars. */
    band: isDark ? { fill: 'none', stroke: cursor } : { fill: glassOf(paneOf(BLACK, BAND)), stroke: 'none' },
    /** What parts one slice from the next, and the inside of a dot. */
    gap: isNeon ? neon.ground : background.paper,
    /** Half the card's border: lines no value is read from. The neon grid is faint enough already. */
    grid: isNeon ? { stroke: glassOf(paneOf(neon.accent, NEON.grid)), opacity: 1 } : { stroke: divider, opacity: 0.5 },
  };
};

/** The inks of a chart's own parts: its words, its lines and the colours series take in turn. */
export const chartInk = (theme: ChartTheme, look: ChartLook, paints: ChartPaints) => {
  const { text } = theme.palette;
  const { neon, roles } = paints;
  const isNeon = look.variant === 'neon';
  const layers = layersOf(theme, look, paints);
  const word = (ink: string): string => statedWord(theme, ink, layers);
  const mark = (ink: string): string => statedMark(theme, ink, layers);
  /** A role as the card takes it, which a wash or a tint of the card may take under what reads on the page. */
  const roleHere = (role: PaintedRole): string => mark(roleMark(theme, role));
  return {
    title: word(isNeon ? neon.accent : text.primary),
    subtitle: word(isNeon ? glassOf(paneOf(neon.accent, NEON.quiet)) : text.secondary),
    tick: word(isNeon ? neon.accent : text.secondary),
    /** The legend's names, and the quiet line in a donut's hole. */
    quiet: word(text.secondary),
    axisName: word(isNeon ? white(GREY.name) : text.secondary),
    ...linesOf(theme, paints, isNeon, mark),
    /** The colours series take in turn where the host brings none. */
    series: isNeon ? neon.series.map(mark) : roles.map(roleHere),
    /** A series of a host that brings an empty list of colours. */
    unset: roleHere(roles[0]),
    spinner: roleHere(paints.accent),
    /** A value written in its slice's own `color`. */
    valueIn: word,
  };
};

export type ChartInk = ReturnType<typeof chartInk>;

/** The quiet words of a tooltip, held on its own paper. */
export const tooltipWord = (theme: ChartTheme): string =>
  statedWord(theme, theme.palette.text.secondary, [theme.palette.background.paper, maybeOver(glassOf(paneOf(WHITE, overlayAlpha(TOOLTIP_ELEVATION))))]);

/** A legend's names where no chart lies around them. */
export const legendWord = (theme: ChartTheme): string => statedWord(theme, theme.palette.text.secondary);
