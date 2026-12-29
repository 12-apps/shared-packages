import type { CSSObject, PaletteColor, Theme } from '@mui/material/styles/index.js';

import {
  HEADING_DEFAULT_COLOR,
  HEADING_DEFAULT_WEIGHT,
  headingGradient,
  headingWeight,
  stepOf,
} from './Heading.metrics';
import { neutralTones } from '../../../tokens/ink';
import { wordOf } from '../../../tokens/ink-for';
import { headingMetrics } from '../../../tokens/typography';
import type { ColorValue } from '../../../tokens/scales';
import { inkHere, wordHere } from '../../../tokens/words-on-fill';
import type { HeadingAlign } from './Heading.base';

// Exhaustive over ColorValue, and deliberately without a fallback. The map
// happened to hold all seven already, but it was `Record<string, string>` with
// `|| text.primary` behind it — so nothing kept it that way, and the eighth
// colour would have rendered as ordinary body text with no complaint. That is
// the failure this whole vocabulary exists to make impossible; `Text` was
// tightened the same way and this one was missed.
const getColorFromTheme = (theme: Theme, color: ColorValue): string => {
  if (color === 'neutral') {
    return inkHere(theme, { ink: wordHere(theme, 'primary') });
  }

  const colorMap: Record<Exclude<ColorValue, 'neutral'>, PaletteColor> = {
    primary: theme.palette.primary,
    secondary: theme.palette.secondary,
    success: theme.palette.success,
    warning: theme.palette.warning,
    info: theme.palette.info,
    danger: theme.palette.error,
  };

  return inkHere(theme, wordOf(colorMap[color]));
};

/** The two-stop gradient each colour paints its glyphs with. */
const PRIMARY_STOPS = (theme: Theme): [string, string] => [
  theme.palette.primary.main,
  theme.palette.secondary.main,
];

// Keyed over the whole vocabulary, with no `?? PRIMARY_STOPS` behind it. Two
// stops were missing — `info` and `neutral` — so a gradient heading in either
// colour painted the PRIMARY gradient and looked deliberate while ignoring the
// prop entirely. The fallback is what hid it, so the fallback is gone.
//
// The MUI-typed twin of `headingGradientStops` in `Heading.metrics.ts`, which
// the native renderer reads off a `UiTheme`; the pairs are the same.
const GRADIENT_STOPS: Record<ColorValue, (theme: Theme) => [string, string]> = {
  primary: PRIMARY_STOPS,
  secondary: (theme) => [theme.palette.secondary.main, theme.palette.primary.main],
  success: (theme) => [theme.palette.success.light, theme.palette.success.dark],
  warning: (theme) => [theme.palette.warning.light, theme.palette.warning.dark],
  info: (theme) => [theme.palette.info.light, theme.palette.info.dark],
  danger: (theme) => [theme.palette.error.light, theme.palette.error.dark],
  // The grey ramp has no light/dark pair: the muted tone into the darkest
  // (`NEUTRAL_GRADIENT_STEPS`, 500 into 900).
  neutral: (theme) => [neutralTones(theme).muted, neutralTones(theme).inverseSurface],
};

const gradientFor = (theme: Theme, color: ColorValue) => {
  // Each stop is held as a flat heading in it would be: the glyphs are painted with every colour between.
  const [from, to] = GRADIENT_STOPS[color](theme).map((stop) => inkHere(theme, { ink: stop })) as [string, string];
  return headingGradient(from, to);
};

export interface HeadingFlags {
  /**
   * The step of the scale to DRAW. Named `customSize` rather than `customLevel`
   * because the rank is no longer what decides it — see `Heading.tsx`, which
   * resolves `size ?? level` before it gets here. This file no longer knows
   * which tag it is styling, and that is the point.
   */
  customSize?: string;
  customColor?: ColorValue;
  customWeight?: string;
  gradient?: boolean;
  /** `align`: CSS's own `start`/`center`/`end`. Unset declares nothing, so the line inherits. */
  customAlign?: HeadingAlign;
}

export const headingSx = (theme: Theme, flags: HeadingFlags): CSSObject => {
  const { customSize, customColor = HEADING_DEFAULT_COLOR, customWeight = HEADING_DEFAULT_WEIGHT, gradient, customAlign } = flags;
  // From the THEME, with the package default underneath — never from a table in
  // this file. A host's `createTheme({ typography: { headingScale } })` is what
  // sets the house scale now; see `tokens/typography.ts` for why it is our own
  // key rather than MUI's `typography.h1`.
  const { normalWeight, ...metrics } = headingMetrics(theme, stepOf(customSize));

  const base: CSSObject = {
    fontFamily: theme.typography.h1.fontFamily,
    margin: 0,
    transition: 'all 0.2s ease',
    ...metrics,
    fontWeight: headingWeight(customWeight, normalWeight),
    ...(customAlign ? { textAlign: customAlign } : {}),
  };

  if (!gradient) {
    return { ...base, color: getColorFromTheme(theme, customColor) };
  }

  // The gradient paints the glyphs themselves, so the text must draw no fill of
  // its own for it to show through.
  return {
    ...base,
    background: gradientFor(theme, customColor),
    backgroundClip: 'text',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    MozBackgroundClip: 'text',
    MozTextFillColor: 'transparent',
  };
};
