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
import { labelEdge, labelGlass, labelMark, type LabelPaint, labelStops, labelTint, labelWord } from './Label.paint';
import { glassOf } from '../../../tokens/glass';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { roleWordOnPaint } from '../../../tokens/painted-ground';
import { type PaintedRole, roleHalo } from '../../../tokens/role-paint';
import type { UiTheme } from '../../../tokens/theme';
import { wordHere } from '../../../tokens/words-on-fill';

export type LabelLook = Required<
  Pick<LabelBaseProps, 'variant' | 'size' | 'color' | 'weight' | 'transform' | 'align' | 'error' | 'disabled' | 'glow' | 'pulse'>
>;

/** The role the label speaks in, as the web's `roleOf`. */
function roleOf({ palette }: UiTheme, { error, disabled, color }: LabelLook): PaintedRole | undefined {
  if (error) return palette.danger;
  return disabled || color === 'neutral' ? undefined : palette[color];
}

const paintOf = (theme: UiTheme, look: LabelLook): LabelPaint => ({ ...look, role: roleOf(theme, look), hovers: false });

/** The colour `error` and `disabled` override before the palette is read, as the web's `textColor`. */
export const labelInk = (theme: UiTheme, look: LabelLook): string => labelWord(theme, paintOf(theme, look));

/** The first stop of the web's gradient, which paints every glyph of the label, its mark included. */
function gradientInk(theme: UiTheme, look: LabelLook): string | undefined {
  if (look.variant !== 'gradient') return undefined;
  return labelStops(theme, paintOf(theme, look), theme.palette[look.color === 'neutral' ? 'primary' : look.color])[0];
}

/** The required mark: red, but in the ink of the words where the label paints them on its own tint or gradient. */
export const labelMarkInk = (theme: UiTheme, look: LabelLook): string =>
  gradientInk(theme, look) ?? labelMark(theme, paintOf(theme, look), theme.palette.danger);

function surfaceStyle(theme: UiTheme, look: LabelLook): ViewStyle | null {
  const borderRadius = theme.spacing(LABEL_GAP_UNITS);
  const paint = paintOf(theme, look);
  switch (look.variant) {
    case 'filled':
      return { borderRadius, backgroundColor: labelTint(theme, paint, LABEL_ALPHA.filled) };
    case 'outlined':
      return { borderRadius, borderWidth: 1, borderColor: labelEdge(theme, paint) };
    case 'glass':
      return {
        borderRadius,
        borderWidth: 1,
        borderColor: glassOf({ color: theme.palette.divider, share: LABEL_ALPHA.glassBorder }),
        backgroundColor: labelGlass(theme, LABEL_ALPHA.glass),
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

export type LabelTextStyle = TextStyle & { color: string; fontSize: number; lineHeight: number };

export function labelTextStyle(theme: UiTheme, look: LabelLook): LabelTextStyle {
  const { fontSize, lineHeight } = LABEL_SIZES[look.size] ?? LABEL_SIZES[LABEL_DEFAULTS.size];
  const ink = labelInk(theme, look);
  const role = roleOf(theme, look);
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
          textShadowColor: role ? roleHalo(role, LABEL_ALPHA.glow) : glassOf({ color: ink, share: LABEL_ALPHA.glow }),
          textShadowOffset: { width: 0, height: 0 },
          textShadowRadius: LABEL_GLOW_BLUR,
        }
      : null),
  };
}

export function labelHelperStyle(theme: UiTheme, error: boolean): TextStyle {
  return {
    ...muiTypeStyle(theme, 'caption', LABEL_HELPER.fontSize),
    color: error ? roleWordOnPaint(theme, theme.palette.danger) : wordHere(theme, 'secondary'),
    marginTop: theme.spacing(LABEL_HELPER.marginTopUnits),
  };
}
