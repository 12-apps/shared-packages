import type { TextStyle, ViewStyle } from 'react-native';

import type { LabelBaseProps } from './Label.base';
import {
  LABEL_ALPHA,
  LABEL_DEFAULTS,
  LABEL_GAP_UNITS,
  LABEL_GLOW_BLUR,
  LABEL_HELPER,
  LABEL_SIZES,
  LABEL_WEIGHTS,
} from './Label.metrics';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { roleRun } from '../../../tokens/role-run';
import type { UiTheme } from '../../../tokens/theme';

export type LabelLook = Required<
  Pick<LabelBaseProps, 'variant' | 'size' | 'color' | 'weight' | 'transform' | 'align' | 'error' | 'disabled' | 'glow'>
>;

/** The colour `error` and `disabled` override before the palette is read, as the web's `textColor`. */
export function labelInk({ palette }: UiTheme, { error, disabled, color }: LabelLook): string {
  if (error) return palette.danger.main;
  if (disabled) return palette.text.disabled;
  return color === 'neutral' ? palette.text.primary : palette[color].main;
}

/** What the filled label's wash is laid from: its colour as typed, as the web's `washColor`. */
function washColor(theme: UiTheme, look: LabelLook): string {
  if (look.error) return tintOf(theme.palette.danger);
  if (look.disabled || look.color === 'neutral') return labelInk(theme, look);
  return tintOf(theme.palette[look.color]);
}

/** The first stop of the web's gradient, which paints every glyph of the label, its mark included. */
function gradientInk(theme: UiTheme, { variant, color }: LabelLook): string | undefined {
  if (variant !== 'gradient') return undefined;
  return roleRun(theme, theme.palette[color === 'neutral' ? 'primary' : color], ['light'], { as: 'text' })[0];
}

export function labelMarkInk(theme: UiTheme, look: LabelLook): string {
  return gradientInk(theme, look) ?? theme.palette.danger.main;
}

function surfaceStyle(theme: UiTheme, look: LabelLook): ViewStyle | null {
  const borderRadius = theme.spacing(LABEL_GAP_UNITS);
  switch (look.variant) {
    case 'filled':
      return { borderRadius, backgroundColor: alpha(washColor(theme, look), LABEL_ALPHA.filled) };
    case 'outlined':
      return { borderRadius, borderWidth: 1, borderColor: alpha(labelInk(theme, look), LABEL_ALPHA.outline) };
    case 'glass':
      return {
        borderRadius,
        borderWidth: 1,
        borderColor: alpha(theme.palette.divider, LABEL_ALPHA.glassBorder),
        backgroundColor: alpha(theme.palette.background.paper, LABEL_ALPHA.glass),
      };
    case 'minimal':
      return { paddingVertical: 0, paddingHorizontal: 0 };
    default:
      return null;
  }
}

export function labelBoxStyle(theme: UiTheme, look: LabelLook): ViewStyle {
  const [vertical, horizontal] = (LABEL_SIZES[look.size] ?? LABEL_SIZES[LABEL_DEFAULTS.size]).paddingUnits;
  return {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    gap: theme.spacing(LABEL_GAP_UNITS),
    paddingVertical: theme.spacing(vertical),
    paddingHorizontal: theme.spacing(horizontal),
    ...surfaceStyle(theme, look),
  };
}

export type LabelTextStyle = TextStyle & { fontSize: number; lineHeight: number };

export function labelTextStyle(theme: UiTheme, look: LabelLook): LabelTextStyle {
  const { fontSize, lineHeight } = LABEL_SIZES[look.size] ?? LABEL_SIZES[LABEL_DEFAULTS.size];
  const ink = labelInk(theme, look);
  return {
    // Words wrap inside the label's row instead of running out of it, one long word included.
    flexShrink: 1,
    minWidth: 0,
    color: gradientInk(theme, look) ?? ink,
    fontFamily: theme.typography.fontFamily,
    fontSize,
    lineHeight: fontSize * lineHeight,
    fontWeight: `${LABEL_WEIGHTS[look.weight]}` as TextStyle['fontWeight'],
    textAlign: look.align,
    textTransform: look.transform,
    ...(look.glow
      ? {
          textShadowColor: alpha(ink, LABEL_ALPHA.glow),
          textShadowOffset: { width: 0, height: 0 },
          textShadowRadius: LABEL_GLOW_BLUR,
        }
      : null),
  };
}

export function labelHelperStyle(theme: UiTheme, error: boolean): TextStyle {
  return {
    ...muiTypeStyle(theme, 'caption', LABEL_HELPER.fontSize),
    color: error ? theme.palette.danger.main : theme.palette.text.secondary,
    marginTop: theme.spacing(LABEL_HELPER.marginTopUnits),
  };
}
