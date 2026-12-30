import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import { alpha } from '@mui/material/styles/index.js';

import {
  BADGE_DESTRUCTIVE_FONT_WEIGHT,
  GLASS_BACKGROUND_ALPHA,
  GLASS_BLUR_PX,
  GLASS_BORDER_ALPHA,
  GLASS_INSET_HIGHLIGHT_ALPHA,
  GLASS_SATURATE,
  OUTLINE_BORDER_WIDTH,
  SECONDARY_BACKGROUND_ALPHA,
  SECONDARY_BORDER_ALPHA,
} from './Badge.metrics';
import type { BadgePalette, BadgeSizeStyles } from './Badge.styles';
import { absoluteInk, onMedia, sheen } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';

/** The chip's box, the same in every variant with text. */
const pill = (theme: Theme, sizeStyles: BadgeSizeStyles): CSSObject => ({
  minWidth: sizeStyles.minWidth,
  height: sizeStyles.height,
  fontSize: rem(theme, sizeStyles.step.fontSize),
  padding: sizeStyles.padding,
  borderRadius: sizeStyles.pillRadius,
});

/** The ink on a chip filled with its own colour. */
const inkOnMain = (theme: Theme, colorPalette: BadgePalette): string =>
  colorPalette.contrastText || theme.palette.getContrastText?.(colorPalette.main) || absoluteInk(theme).white;

/** The run a `gradient` chip is filled with; a brand's ends on its hover, the shade its own ink is held on. */
export const gradientFill = ({ main, dark, hover, brand }: BadgePalette): string =>
  `linear-gradient(135deg, ${main} 0%, ${(brand ? hover : dark) || main} 100%)`;

const BADGE_VARIANTS: Record<
  string,
  (theme: Theme, colorPalette: BadgePalette, sizeStyles: BadgeSizeStyles) => CSSObject
> = {
  default: (theme, colorPalette, sizeStyles) => ({
        backgroundColor: colorPalette.main,
        color: inkOnMain(theme, colorPalette),
        ...pill(theme, sizeStyles) }),
  dot: (theme, colorPalette, sizeStyles) => ({
        backgroundColor: colorPalette.main,
        width: sizeStyles.dotSize,
        height: sizeStyles.dotSize,
        minWidth: sizeStyles.dotSize,
        borderRadius: '50%',
        padding: 0 }),
  count: (theme, colorPalette, sizeStyles) => ({
        backgroundColor: colorPalette.main,
        color: inkOnMain(theme, colorPalette),
        ...pill(theme, sizeStyles),
        borderRadius: '50%' }),
  gradient: (theme, colorPalette, sizeStyles) => ({
        background: gradientFill(colorPalette),
        color: colorPalette.brand ? inkOnMain(theme, colorPalette) : onMedia(theme),
        ...pill(theme, sizeStyles) }),
  glass: (theme, colorPalette, sizeStyles) => ({
        backgroundColor: alpha(colorPalette.main, GLASS_BACKGROUND_ALPHA),
        backdropFilter: `blur(${rem(theme, GLASS_BLUR_PX)}) saturate(${GLASS_SATURATE * 100}%)`,
        WebkitBackdropFilter: `blur(${rem(theme, GLASS_BLUR_PX)}) saturate(${GLASS_SATURATE * 100}%)`,
        border: `1px solid ${alpha(colorPalette.main, GLASS_BORDER_ALPHA)}`,
        color: colorPalette.main,
        ...pill(theme, sizeStyles),
        boxShadow: `inset 0 ${rems(theme, 1, 1)} ${sheen(theme, GLASS_INSET_HIGHLIGHT_ALPHA)}` }),
  outline: (theme, colorPalette, sizeStyles) => ({
        backgroundColor: 'transparent',
        border: `${rem(theme, OUTLINE_BORDER_WIDTH)} solid ${colorPalette.main}`,
        color: colorPalette.main,
        ...pill(theme, sizeStyles) }),
  secondary: (theme, colorPalette, sizeStyles) => ({
        backgroundColor: alpha(colorPalette.main, SECONDARY_BACKGROUND_ALPHA),
        color: colorPalette.main,
        border: `1px solid ${alpha(colorPalette.main, SECONDARY_BORDER_ALPHA)}`,
        ...pill(theme, sizeStyles) }),
  destructive: (theme, colorPalette, sizeStyles) => ({
        backgroundColor: theme.palette.error.main,
        color: theme.palette.error.contrastText,
        ...pill(theme, sizeStyles),
        fontWeight: BADGE_DESTRUCTIVE_FONT_WEIGHT }),
  success: (theme, colorPalette, sizeStyles) => ({
        backgroundColor: theme.palette.success.main,
        color: theme.palette.success.contrastText,
        ...pill(theme, sizeStyles) }),
  warning: (theme, colorPalette, sizeStyles) => ({
        backgroundColor: theme.palette.warning.main,
        color: theme.palette.warning.contrastText,
        ...pill(theme, sizeStyles) }) };

export const badgeVariantStyles = (
  theme: Theme,
  colorPalette: BadgePalette,
  sizeStyles: BadgeSizeStyles,
  customVariant?: string,
): CSSObject =>
  customVariant ? (BADGE_VARIANTS[customVariant]?.(theme, colorPalette, sizeStyles) ?? {}) : {};

