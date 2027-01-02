import type { TextStyle, ViewStyle } from 'react-native';

import { PHASE_INK, type PhaseKey } from './timing-diagram-model';
import { barGlow, barMark, frameLines, framePanes, frameWord, phaseMark, tipPaint, totalWord } from './TimingDiagram.ink';
import { TIMING_DIAGRAM_METRICS as M } from './TimingDiagram.metrics';
import { ELEVATION_SHADOWS, TIMING_PHASES } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { drop } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';

/** A design px as the reader's font scale draws it: what `rem` is on the web. */
export type Scale = (px: number) => number;

/** A phase's colour, as a mark on the diagram's frame. */
export const phaseColor = (theme: UiTheme, key: PhaseKey): string => phaseMark(theme, TIMING_PHASES[PHASE_INK[key]]);

/** The same for a bar with its time on it. */
export const labelledColor = (theme: UiTheme, key: PhaseKey): string => barMark(theme, TIMING_PHASES[PHASE_INK[key]]);

const textStyle = (theme: UiTheme, fontSize: number, fontWeight: TextStyle['fontWeight']): TextStyle => ({
  ...muiTypeStyle(theme, 'body1', fontSize),
  fontWeight,
  color: frameWord(theme, theme.palette.text.secondary),
});

export const frameStyle = (theme: UiTheme): ViewStyle => ({
  padding: theme.spacing(M.frame.paddingUnits),
  backgroundColor: framePanes(theme)[0],
  borderWidth: 1,
  borderColor: frameLines(theme).border,
  borderRadius: theme.radius.md * M.frame.radiusFactor,
  boxShadow: ELEVATION_SHADOWS[2],
});

export const headingStyle = (theme: UiTheme): TextStyle => {
  const type = muiTypeStyle(theme, 'h6');
  // MUI's `gutterBottom`: 0.35em.
  return { ...type, fontWeight: 'bold', marginBottom: type.fontSize * 0.35, color: frameWord(theme, theme.palette.text.primary) };
};

/** The hairline over the axis, the legend and the total. */
export const ruledStyle = (theme: UiTheme, units: { above: number; below: number }): ViewStyle => ({
  marginTop: theme.spacing(units.above),
  paddingTop: theme.spacing(units.below),
  borderTopWidth: 1,
  borderTopColor: frameLines(theme).rule,
});

export const axisLabelStyle = (theme: UiTheme): TextStyle => textStyle(theme, M.waterfall.axisFontSize, '500');
export const legendLabelStyle = (theme: UiTheme): TextStyle => ({
  ...textStyle(theme, M.legend.fontSize, '400'),
  flexShrink: 1,
});
export const captionStyle = (theme: UiTheme, fontWeight: TextStyle['fontWeight'] = '400'): TextStyle => ({
  ...muiTypeStyle(theme, 'caption'),
  fontWeight,
  color: frameWord(theme, theme.palette.text.secondary),
});
export const totalStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body2'),
  fontWeight: 'bold',
  color: totalWord(theme),
});
export const rowLabelStyle = (theme: UiTheme): TextStyle => textStyle(theme, M.horizontal.fontSize, '500');
export const rowValueStyle = (theme: UiTheme, color: string): TextStyle => ({
  ...textStyle(theme, M.horizontal.fontSize, '600'),
  textAlign: 'right',
  color: frameWord(theme, color),
});

/** A bar's own shadow, in its own colour. */
export const barShadow = (color: string, shadow: { offsetY: number; blurRadius: number; alpha: number }): ViewStyle => ({
  boxShadow: drop(shadow.offsetY, shadow.blurRadius, barGlow(color, shadow.alpha)),
});

export type BarTextStyle = TextStyle & { fontSize: number };

/** The time inside a bar. Two such lines fit the bar's height. */
export const barTextStyle = (theme: UiTheme, fontSize: number, fontWeight: '500' | '600', color: string): BarTextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize,
  lineHeight: fontSize * 1.2,
  fontWeight,
  color,
});

export const tipStyle = (theme: UiTheme): ViewStyle => ({
  flexShrink: 1,
  maxWidth: M.tip.maxWidth,
  paddingVertical: M.tip.paddingVertical,
  paddingHorizontal: M.tip.paddingHorizontal,
  borderRadius: theme.radius.md,
  backgroundColor: tipPaint(theme).backgroundColor,
});

export const tipTextStyle = (theme: UiTheme): TextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: M.tip.fontSize,
  lineHeight: M.tip.lineHeight,
  color: tipPaint(theme).color,
});
