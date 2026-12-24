import type { TextStyle, ViewStyle } from 'react-native';

import { TOOLTIP } from './Chart.metrics';
import type { ChartProps } from './Chart.types.native';
import { alpha, blend } from '../../../tokens/color';
import { tintStep } from '../../../tokens/declared-role';
import { DATA_VIZ_NEON, ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { seriesInk } from '../../../tokens/series-ink';
import { halo, WHITE } from '../../../tokens/shadow';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';

/** recharts' own inks, which the web chart leaves as they are. */
export const RECHARTS_INK = { axis: '#666', axisName: '#808080', dot: '#fff', slice: '#fff', cursor: '#ccc' } as const;

/** What MUI washes a dark `Paper` with at elevation 1, and at elevation 4. */
const DARK_PAPER_WASH = 0.051;
const DARK_RAISED_WASH = 0.092;

export const accentOf = (theme: UiTheme, color: ChartProps['color']): UiPaletteColor => theme.palette[color ?? 'primary'];

/** The colours series take in turn. */
export function chartPalette(theme: UiTheme, variant: ChartProps['variant'], colors?: string[]): string[] {
  if (colors) return colors;
  if (variant === 'neon') return [...DATA_VIZ_NEON.series];
  const { primary, secondary, success, warning, danger, info } = theme.palette;
  return [primary, secondary, success, warning, danger, info].map((role) => seriesInk(theme, role));
}

/** A `Paper`'s colour: a dark one is a step lighter than the palette's. */
const paper = (theme: UiTheme, ground: string, wash = DARK_PAPER_WASH): string =>
  theme.mode === 'dark' ? blend(ground, WHITE, wash) : ground;

function variantSurface(theme: UiTheme, props: ChartProps): ViewStyle {
  const ground = theme.palette.background.paper;
  switch (props.variant) {
    case 'glass':
      return {
        backgroundColor: alpha(paper(theme, ground), props.glass ? 0.1 : 0.9),
        borderWidth: 1,
        borderColor: alpha(theme.palette.divider, 0.1),
      };
    case 'gradient':
      // React Native core has no gradient fill: the 135° run takes its first stop.
      return { backgroundColor: props.gradient ? alpha(tintStep(accentOf(theme, props.color), 'light'), 0.05) : ground };
    case 'elevated':
      return { backgroundColor: paper(theme, ground), boxShadow: ELEVATION_SHADOWS[4] };
    case 'minimal':
      return { backgroundColor: theme.mode === 'dark' ? alpha(WHITE, DARK_PAPER_WASH) : 'transparent' };
    case 'neon':
      return {
        backgroundColor: paper(theme, DATA_VIZ_NEON.ground),
        borderWidth: 1,
        borderColor: alpha(DATA_VIZ_NEON.accent, 0.3),
      };
    default:
      return { backgroundColor: paper(theme, ground) };
  }
}

/** The card the chart stands on. */
export function surfaceStyle(theme: UiTheme, props: ChartProps): ViewStyle {
  const glow = props.glow ? { boxShadow: halo(30, alpha(accentOf(theme, props.color).main, 0.4)) } : {};
  return {
    borderRadius: theme.spacing(1),
    boxShadow: ELEVATION_SHADOWS[1],
    ...glow,
    ...variantSurface(theme, props),
    ...(props.disabled ? { opacity: 0.5, pointerEvents: 'none' } : {}),
    // The web's pulse animates the shadow itself, so no other shadow shows under it.
    ...(props.pulse ? { boxShadow: undefined } : {}),
  };
}

/** What the plot is drawn on: the card's own paper, or what is behind it seen through the card's wash. */
export function chartGround({ backgroundColor }: ViewStyle, { variant, gradient }: ChartProps): { paper: boolean; fill?: string | null } {
  if (variant !== 'glass' && variant !== 'minimal' && !(variant === 'gradient' && gradient)) return { paper: true };
  return { paper: false, fill: backgroundColor === 'transparent' ? null : String(backgroundColor) };
}

/** The tooltip's own card, over the chart's. */
export const tooltipSurface = (theme: UiTheme): ViewStyle => ({
  backgroundColor: paper(theme, theme.palette.background.paper, DARK_RAISED_WASH),
  borderRadius: theme.radius.md,
  borderWidth: 1,
  borderColor: theme.palette.divider,
  boxShadow: ELEVATION_SHADOWS[4],
  paddingHorizontal: theme.spacing(TOOLTIP.acrossUnits),
  paddingVertical: theme.spacing(TOOLTIP.downUnits),
});

export function titleStyle(theme: UiTheme, variant: ChartProps['variant']): TextStyle {
  const color = variant === 'neon' ? DATA_VIZ_NEON.accent : theme.palette.text.primary;
  return { ...muiTypeStyle(theme, 'h6'), fontWeight: '600', color };
}

export function subtitleStyle(theme: UiTheme, variant: ChartProps['variant']): TextStyle {
  const color = variant === 'neon' ? alpha(DATA_VIZ_NEON.accent, 0.7) : theme.palette.text.secondary;
  return { ...muiTypeStyle(theme, 'body2'), color };
}

export interface GridInk {
  stroke: string;
  opacity: number;
}

/** Half the card's border, as on the web; the neon grid is faint enough already. */
export const gridInk = (theme: UiTheme, variant: ChartProps['variant']): GridInk =>
  variant === 'neon'
    ? { stroke: alpha(DATA_VIZ_NEON.accent, 0.1), opacity: 1 }
    : { stroke: theme.palette.divider, opacity: 0.5 };

/** Height of an axis label's line, over its type size. */
export const TICK_LINE = 1.5;

/** Axis labels: figures of one width, so they line up between rows. */
export const tickStyle = (theme: UiTheme, variant: ChartProps['variant'], fontPx: number): TextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: fontPx,
  lineHeight: fontPx * TICK_LINE,
  fontVariant: ['tabular-nums'],
  color: variant === 'neon' ? DATA_VIZ_NEON.accent : theme.palette.text.secondary,
});
