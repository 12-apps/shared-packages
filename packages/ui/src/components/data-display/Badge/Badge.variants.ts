import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import {
  BADGE_DESTRUCTIVE_FONT_WEIGHT,
  GLASS_INSET_HIGHLIGHT_ALPHA,
  OUTLINE_BORDER_WIDTH,
} from './Badge.metrics';
import type { BadgeColours } from './Badge.paint';
import type { BadgeSizeStyles } from './Badge.styles';
import { sheen } from '../../../tokens/ink';
import { roleGradient } from '../../../tokens/role-paint';
import { rem, rems } from '../../../tokens/relative';

/** The chip's box, the same in every variant with text. */
const pill = (theme: Theme, sizeStyles: BadgeSizeStyles): CSSObject => ({
  minWidth: sizeStyles.minWidth,
  height: sizeStyles.height,
  fontSize: rem(theme, sizeStyles.step.fontSize),
  padding: sizeStyles.padding,
  borderRadius: sizeStyles.pillRadius,
});

/** What a badge is filled with: its ground, or the run a `gradient` one makes of it. */
export const badgeFill = ({ ground, end }: BadgeColours): string => (end ? roleGradient(135, `${ground} 0%`, `${end} 100%`) : ground);

/** A filled badge: its ground under its words, inside the line the theme states for a fill the page swallows. */
const filled = ({ ground, words, line }: BadgeColours): CSSObject => ({ backgroundColor: ground, color: words, ...(line && { borderColor: line }) });

const BADGE_VARIANTS: Record<
  string,
  (theme: Theme, colours: BadgeColours, sizeStyles: BadgeSizeStyles) => CSSObject
> = {
  default: (theme, colours, sizeStyles) => ({
        ...filled(colours),
        ...pill(theme, sizeStyles) }),
  dot: (theme, colours, sizeStyles) => ({
        ...filled(colours),
        width: sizeStyles.dotSize,
        height: sizeStyles.dotSize,
        minWidth: sizeStyles.dotSize,
        borderRadius: '50%',
        padding: 0 }),
  count: (theme, colours, sizeStyles) => ({
        ...filled(colours),
        ...pill(theme, sizeStyles),
        borderRadius: '50%' }),
  gradient: (theme, colours, sizeStyles) => ({
        ...filled(colours),
        background: badgeFill(colours),
        ...pill(theme, sizeStyles) }),
  glass: (theme, colours, sizeStyles) => ({
        ...filled(colours),
        borderWidth: 1,
        ...pill(theme, sizeStyles),
        boxShadow: `inset 0 ${rems(theme, 1, 1)} ${sheen(theme, GLASS_INSET_HIGHLIGHT_ALPHA)}` }),
  outline: (theme, colours, sizeStyles) => ({
        ...filled(colours),
        borderWidth: rem(theme, OUTLINE_BORDER_WIDTH),
        ...pill(theme, sizeStyles) }),
  secondary: (theme, colours, sizeStyles) => ({
        ...filled(colours),
        borderWidth: 1,
        ...pill(theme, sizeStyles) }),
  destructive: (theme, colours, sizeStyles) => ({
        ...filled(colours),
        ...pill(theme, sizeStyles),
        fontWeight: BADGE_DESTRUCTIVE_FONT_WEIGHT }),
  success: (theme, colours, sizeStyles) => ({
        ...filled(colours),
        ...pill(theme, sizeStyles) }),
  warning: (theme, colours, sizeStyles) => ({
        ...filled(colours),
        ...pill(theme, sizeStyles) }) };

export const badgeVariantStyles = (
  theme: Theme,
  colours: BadgeColours,
  sizeStyles: BadgeSizeStyles,
  customVariant?: string,
): CSSObject =>
  customVariant ? (BADGE_VARIANTS[customVariant]?.(theme, colours, sizeStyles) ?? {}) : {};
