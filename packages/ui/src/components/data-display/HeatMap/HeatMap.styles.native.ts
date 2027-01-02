import type { TextStyle, ViewStyle } from 'react-native';

import type { HeatMapFit } from './heat-map-model';
import { HEAT_MAP_METRICS as M } from './HeatMap.metrics';
import { MUI_TYPE } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { statedWord } from '../../../tokens/words-on-fill';

/** React Native wants the weight as a string. */
export const weightOf = (weight: number): TextStyle['fontWeight'] => String(weight) as TextStyle['fontWeight'];

/** Air between a row's label and its first cell, in design px (the web's `pr`). */
const ROW_LABEL_AIR = { dense: 2, regular: 4 } as const;

/** The figures' type size at a step, before the reader's font scale (`Text` applies that). */
export function figureSize({ compact, dense }: HeatMapFit): number {
  if (dense) return M.denseFontSize;
  return compact ? M.compactFontSize : M.fontSize;
}

/** Between cells and around the grid, both ways: the web table's `border-spacing`. */
export function gapOf({ dense }: HeatMapFit): number {
  return dense ? M.denseGap : M.gap;
}

export function axisTextStyle(theme: UiTheme, fit: HeatMapFit): TextStyle {
  return {
    fontFamily: theme.typography.fontFamily,
    fontSize: figureSize(fit),
    // The ratio the web's table inherits: it is what gives the header row its height.
    lineHeight: figureSize(fit) * MUI_TYPE.body1.lineHeight,
    fontWeight: weightOf(theme.typography.weights.medium),
    color: statedWord(theme, theme.palette.text.secondary),
  };
}

/** Each column takes an equal share of what the row-label column leaves. */
export const COLUMN_STYLE: ViewStyle = { flex: 1, minWidth: 0 };

export function rowLabelStyle(theme: UiTheme, fit: HeatMapFit, scale: (px: number) => number, width: number): TextStyle {
  return {
    ...axisTextStyle(theme, fit),
    width: scale(width),
    paddingRight: scale(fit.dense ? ROW_LABEL_AIR.dense : ROW_LABEL_AIR.regular),
  };
}

export function cellStyle(fit: HeatMapFit, scale: (px: number) => number): ViewStyle {
  return {
    ...COLUMN_STYLE,
    height: scale(fit.transposed ? M.cellHeightTransposed : M.cellHeight),
    borderRadius: scale(M.radius),
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  };
}

export function figureStyle(theme: UiTheme, fit: HeatMapFit, color: string, above: boolean): TextStyle {
  const { bold, normal } = theme.typography.weights;
  return {
    fontFamily: theme.typography.fontFamily,
    fontSize: figureSize(fit),
    fontWeight: weightOf(above ? bold : normal),
    fontVariant: ['tabular-nums'],
    color,
  };
}

/** An unmeasured cell's dashed ring in `color`, `inset` px inside the box it marks. */
export function ringStyle(color: string, inset: number, radius: number): ViewStyle {
  return {
    position: 'absolute',
    top: inset,
    right: inset,
    bottom: inset,
    left: inset,
    borderWidth: M.unmeasuredRing,
    borderStyle: 'dashed',
    borderColor: color,
    borderRadius: radius,
  };
}
