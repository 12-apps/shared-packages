import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { fieldEdge } from '../../../tokens/field-edge';
import { fieldRadius } from '../../../tokens/field-radius';
import { asFieldSize, fieldHeight } from '../../../tokens/field-height';
import { glassOf } from '../../../tokens/glass';
import { absoluteInk, controlNeutral } from '../../../tokens/ink';
import { edgeOnPaint, fillOf, markedEdge, wordOnPaint } from '../../../tokens/painted-ground';
import { rem } from '../../../tokens/relative';
import type { PaintedRole } from '../../../tokens/role-paint';

import { errorEdge } from '../Input/Input.styles';

import { OTP_FIT_MIN_HEIGHT_PX, OTP_FIT_MIN_WIDTH_PX, OTP_FONT_PX } from './InputOTP.metrics';

interface ColorPalette extends PaintedRole {
  dark?: string;
  light?: string;
  contrastText?: string;
}

/** `neutral` is not a MUI palette entry, so it is built from the grey ramp. Its grey is too dark a line on a dark theme, where the quiet ink draws it. */
const neutralPalette = (theme: Theme): ColorPalette => ({ ...controlNeutral(theme), ink: theme.palette.text.secondary });

/** `danger` is this component's name for the error palette. */
const namedPalette = (theme: Theme, color: string): ColorPalette => {
  const colorMap: Record<string, ColorPalette> = {
    primary: theme.palette.primary,
    secondary: theme.palette.secondary,
    success: theme.palette.success,
    warning: theme.palette.warning,
    info: theme.palette.info,
    danger: theme.palette.error,
  };

  return colorMap[color] || theme.palette.primary;
};

const getColorFromTheme = (theme: Theme, color: string): ColorPalette => {
  if (color === 'neutral') {
    return neutralPalette(theme);
  }

  const palette = namedPalette(theme, color);
  const { primary } = theme.palette;

  return {
    // The solved mark and wash, where the theme states them.
    ...palette,
    main: palette.main || primary.main,
    dark: palette.dark || palette.main || primary.dark,
    light: palette.light || palette.main || primary.light,
    contrastText: palette.contrastText || absoluteInk(theme).white,
  };
};

type SizeKey = keyof typeof OTP_FONT_PX;

export interface OtpSlotFlags {
  customColor?: string;
  customSize?: string;
  glass?: boolean;
  /** Taken and not drawn, as on native. */
  gradient?: boolean;
  /** `fit="width"`: share the row's width instead of drawing a square (FUT-4585). */
  fitWidth?: boolean;
}

interface SlotBox {
  /** The slot's own footprint in the row. */
  outer: CSSObject;
  /** The outlined input inside it. */
  inner: CSSObject;
}

/**
 * A slot's box. By default a square of the field height, inside and out.
 *
 * Under `fit="width"` (FUT-4585), the native `otpFitBox` in CSS: the slot keeps
 * the field's height (never under the 40px touch floor) and takes an equal
 * share of the row, never wider than it is tall, never under 32px; the input
 * fills it.
 */
const slotBox = (theme: Theme, side: string, fitWidth: boolean | undefined): SlotBox => {
  if (!fitWidth) return { outer: { width: side, height: side }, inner: { width: side, height: side } };
  const height = `max(${side}, ${rem(theme, OTP_FIT_MIN_HEIGHT_PX)})`;
  return {
    outer: { flex: '1 1 0', minWidth: rem(theme, OTP_FIT_MIN_WIDTH_PX), maxWidth: height, height },
    inner: { width: '100%', height },
  };
};

export const otpSlotSx = (theme: Theme, flags: OtpSlotFlags): CSSObject => {
  const { customColor = 'primary', customSize = 'md', glass, fitWidth } = flags;
  const palette = getColorFromTheme(theme, customColor);
  const fontPx = OTP_FONT_PX[customSize as SizeKey] ?? OTP_FONT_PX.md;
  // A slot is a field: a square of the theme's field height for its size.
  const side = fieldHeight(theme, asFieldSize(customSize));

  const box = slotBox(theme, side, fitWidth);
  const pane = glass ? glassOf({ color: theme.palette.background.paper, share: 0.1 }) : undefined;
  const paints = pane ? [pane] : [];
  const engaged = markedEdge(theme, palette, paints);
  const resting = edgeOnPaint(theme, fieldEdge(theme), paints);

  return {
    ...box.outer,
    '& .MuiOutlinedInput-root': {
      ...box.inner,
      fontSize: rem(theme, fontPx),
      fontWeight: 600,
      textAlign: 'center',
      borderRadius: fieldRadius(theme),
      '&:not(.Mui-disabled)': { color: wordOnPaint(theme, theme.palette.text.primary, paints) },
      ...(pane && {
        backgroundColor: pane,
        backdropFilter: `blur(${rem(theme, 20)})`,
        '& fieldset': { border: `1px solid ${resting}` },
      }),
      '& input': { textAlign: 'center', padding: 0, fontWeight: 'inherit' },
      ...(!glass && { '& fieldset': { borderColor: resting } }),
      '&:hover fieldset': { borderColor: engaged },
      '&.Mui-focused fieldset': { borderColor: engaged, borderWidth: rem(theme, 2) },
      ...(fillOf(theme) ? { '&.Mui-error:not(.Mui-disabled) fieldset': { borderColor: errorEdge(theme, paints) } } : {}),
    },
  };
};
