import type { TextStyle, ViewStyle } from 'react-native';

import { cardGrounds, chartCard, type ChartInk, chartInk, type ChartLook, type ChartPaints, glowOf } from './Chart.ink';
import { TOOLTIP } from './Chart.metrics';
import type { ChartProps } from './Chart.props.native';
import { glassOf, paneOf } from '../../../tokens/glass';
import { DATA_VIZ_NEON, ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { paintedBy } from '../../../tokens/page-around';
import { overlayAlpha, raisedEdgeColor } from '../../../tokens/raised-paper.core';
import { halo, WHITE } from '../../../tokens/shadow';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';

export const accentOf = (theme: UiTheme, color: ChartProps['color']): UiPaletteColor => theme.palette[color ?? 'primary'];

/** What this theme names for a chart: the accent of `color` and the roles in turn. */
const paintsOf = (theme: UiTheme, color: ChartProps['color']): ChartPaints => {
  const { primary, secondary, success, warning, danger, info } = theme.palette;
  return { neon: DATA_VIZ_NEON, accent: accentOf(theme, color), roles: [primary, secondary, success, warning, danger, info] };
};

/** The inks of the chart `look` asks for, inside what lies around it. */
export const inkOfChart = (theme: UiTheme, look: ChartLook & Pick<ChartProps, 'color'>): ChartInk => chartInk(theme, look, paintsOf(theme, look.color));

/** The theme the spinner is drawn in: its role is the one held on the card, and the card's own colours are what it stands on, so no part holds it again on what the card covers. */
export const spinnerTheme = (theme: UiTheme, look: ChartLook & Pick<ChartProps, 'color'>): UiTheme => {
  const paints = paintsOf(theme, look.color);
  const role = { ...paints.accent, main: chartInk(theme, look, paints).spinner };
  const onCard = paintedBy(theme, { own: cardGrounds(theme, look, paints) });
  return { ...onCard, palette: { ...onCard.palette, [look.color ?? 'primary']: role } };
};

/** The elevations of a chart's `Paper` and of its tooltip's. */
const ELEVATION = { card: 1, tooltip: 4 } as const;

/** A `Paper`'s colour: a dark one is a step lighter than the palette's. */
const paper = (theme: UiTheme, ground: string, elevation: number = ELEVATION.card): string =>
  theme.mode === 'dark' ? raisedEdgeColor(ground, elevation) : ground;

function variantSurface(theme: UiTheme, props: ChartProps): ViewStyle {
  const ground = theme.palette.background.paper;
  const card = chartCard(theme, props, paintsOf(theme, props.color));
  switch (props.variant) {
    case 'glass':
      return { backgroundColor: card.glass, borderWidth: 1, borderColor: card.glassBorder };
    case 'gradient':
      // React Native core has no gradient fill: the 135° run takes its first stop.
      return { backgroundColor: card.stops?.[0] ?? ground };
    case 'elevated':
      return { backgroundColor: paper(theme, ground), boxShadow: ELEVATION_SHADOWS[4] };
    case 'minimal':
      return { backgroundColor: theme.mode === 'dark' ? glassOf(paneOf(WHITE, overlayAlpha(ELEVATION.card))) : 'transparent' };
    case 'neon':
      return { backgroundColor: paper(theme, card.neon), borderWidth: 1, borderColor: card.neonBorder };
    default:
      return { backgroundColor: paper(theme, ground) };
  }
}

/** The card the chart stands on. */
export function surfaceStyle(theme: UiTheme, props: ChartProps): ViewStyle {
  const glow = props.glow ? { boxShadow: halo(30, glowOf(accentOf(theme, props.color)).lit) } : {};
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

/** The tooltip's own card, over the chart's. */
export const tooltipSurface = (theme: UiTheme): ViewStyle => ({
  backgroundColor: paper(theme, theme.palette.background.paper, ELEVATION.tooltip),
  borderRadius: theme.radius.md,
  borderWidth: 1,
  borderColor: theme.palette.divider,
  boxShadow: ELEVATION_SHADOWS[4],
  paddingHorizontal: theme.spacing(TOOLTIP.acrossUnits),
  paddingVertical: theme.spacing(TOOLTIP.downUnits),
});

export const titleStyle = (theme: UiTheme, look: ChartLook): TextStyle => ({
  ...muiTypeStyle(theme, 'h6'),
  fontWeight: '600',
  color: inkOfChart(theme, look).title,
});

export const subtitleStyle = (theme: UiTheme, look: ChartLook): TextStyle => ({ ...muiTypeStyle(theme, 'body2'), color: inkOfChart(theme, look).subtitle });

/** Height of an axis label's line, over its type size. */
export const TICK_LINE = 1.5;

/** Axis labels: figures of one width, so they line up between rows. */
export const tickStyle = (theme: UiTheme, ink: ChartInk, fontPx: number): TextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: fontPx,
  lineHeight: fontPx * TICK_LINE,
  fontVariant: ['tabular-nums'],
  color: ink.tick,
});
