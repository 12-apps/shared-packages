import type { CSSObject, SxProps, Theme } from '@mui/material/styles/index.js';

import { VISUALLY_HIDDEN_SX } from '../../../platform/visually-hidden';
import { LABEL_ALPHA, LABEL_GAP_UNITS, LABEL_GLOW_BLUR, LABEL_PULSE, LABEL_SIZES, LABEL_WEIGHTS } from './Label.metrics';
import {
  labelBareWord,
  labelEdge,
  labelGlass,
  labelHoverEdge,
  labelHoverWord,
  labelMark,
  type LabelPaint,
  labelStops,
  labelTint,
  labelWord,
} from './Label.paint';
import type { LabelProps } from './Label.types';
import { glassOf } from '../../../tokens/glass';
import { type PaintedRole, roleBannerLine, roleGradient, roleHalo, roleWash } from '../../../tokens/role-paint';
import { accentFor, rem } from '../../../tokens/scales';

type Size = NonNullable<LabelProps['size']>;
type Variant = NonNullable<LabelProps['variant']>;
type Weight = NonNullable<LabelProps['weight']>;

export const sizeStyles = (theme: Theme, size: Size): CSSObject => {
  const { fontSize, lineHeight, paddingUnits } = LABEL_SIZES[size] ?? LABEL_SIZES.md;
  return { fontSize: rem(theme, fontSize), lineHeight, padding: theme.spacing(...paddingUnits) };
};

const fontWeight = (weight: Weight) => LABEL_WEIGHTS[weight] ?? LABEL_WEIGHTS.regular;

export interface LabelStyleFlags {
  variant: Variant;
  size: Size;
  color: NonNullable<LabelProps['color']>;
  weight: Weight;
  transform: NonNullable<LabelProps['transform']>;
  align: NonNullable<LabelProps['align']>;
  error: boolean;
  disabled: boolean;
  glow: boolean;
  pulse: boolean;
  ripple: boolean;
  srOnly: boolean;
  nowrap: boolean;
  truncate: boolean;
  clickable: boolean;
}

/** The role the label speaks in, which error overrides. A disabled or neutral label speaks in none, and writes in the text's own inks. */
const roleOf = (theme: Theme, { error, disabled, color }: LabelStyleFlags): PaintedRole | undefined => {
  if (error) return theme.palette.error;
  return disabled || color === 'neutral' ? undefined : accentFor(theme, color);
};

const paintOf = (theme: Theme, flags: LabelStyleFlags): LabelPaint => ({ ...flags, role: roleOf(theme, flags), hovers: flags.clickable });

/** The text colour, which error and disabled override before the palette is consulted at all. */
export const textColor = (theme: Theme, flags: LabelStyleFlags): string => labelWord(theme, paintOf(theme, flags));

/** The colour of the required marker. */
export const markColor = (theme: Theme, flags: LabelStyleFlags): string => labelMark(theme, paintOf(theme, flags), theme.palette.error);

/** The ripple that expands from the centre on press, for clickable labels. */
const rippleStyles = (theme: Theme): CSSObject => ({
  overflow: 'hidden',
  // The ripple spreads under the words, never over them.
  isolation: 'isolate',
  '&::after': {
    zIndex: -1,
    content: '""',
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 0,
    height: 0,
    borderRadius: '50%',
    backgroundColor: roleWash(theme.palette.primary, 0.3),
    transform: 'translate(-50%, -50%)',
    transition: 'width 0.6s, height 0.6s',
  },
  '&:active::after': { width: '300%', height: '300%' },
});

interface SurfaceInput {
  theme: Theme;
  flags: LabelStyleFlags;
  paint: LabelPaint;
}

/**
 * Each variant's own additions. Every arm previously re-spread the same base,
 * glow, pulse and ripple objects and re-derived the colour for each use; the
 * shared prefix is applied once by `labelStyles`.
 *
 * The hover rules are only attached when the label is clickable, which is what
 * the `onClick ? {…} : {}` in every arm was saying.
 */
const SURFACES: Record<Variant, (input: SurfaceInput) => CSSObject> = {
  filled: ({ theme, flags, paint }) => ({
    backgroundColor: labelTint(theme, paint, LABEL_ALPHA.filled),
    borderRadius: theme.spacing(LABEL_GAP_UNITS),
    '&:hover': flags.clickable
      ? {
          color: labelHoverWord(theme, paint, LABEL_ALPHA.filledHover),
          backgroundColor: labelTint(theme, paint, LABEL_ALPHA.filledHover),
        }
      : {},
  }),

  outlined: ({ theme, flags, paint }) => ({
    border: `1px solid ${labelEdge(theme, paint)}`,
    borderRadius: theme.spacing(LABEL_GAP_UNITS),
    '&:hover': flags.clickable
      ? {
          color: labelHoverWord(theme, paint, LABEL_ALPHA.outlinedHover),
          borderColor: labelHoverEdge(theme, paint),
          backgroundColor: labelTint(theme, paint, LABEL_ALPHA.outlinedHover),
        }
      : {},
  }),

  glass: ({ theme, flags }) => ({
    backgroundColor: labelGlass(theme, LABEL_ALPHA.glass),
    backdropFilter: `blur(${rem(theme, 10)})`,
    border: `1px solid ${glassOf({ color: theme.palette.divider, share: LABEL_ALPHA.glassBorder })}`,
    borderRadius: theme.spacing(LABEL_GAP_UNITS),
    '&:hover': flags.clickable
      ? {
          backgroundColor: labelGlass(theme, LABEL_ALPHA.glassHover),
          borderColor: roleBannerLine(theme.palette.primary, 0.3),
        }
      : {},
  }),

  gradient: ({ theme, flags, paint }) => {
    // `neutral` has no accent of its own in the gradient; it borrows primary,
    // which is what this branch already did before the vocabulary was named.
    const role = accentFor(theme, flags.color === 'neutral' ? 'primary' : flags.color);
    const [from, to] = labelStops(theme, paint, role);
    const clip = {
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      backgroundClip: 'text',
    };

    return {
      background: roleGradient(135, from, to),
      ...clip,
      '&:hover': flags.clickable
        ? {
            background: roleGradient(135, to, from),
            ...clip,
          }
        : {},
    };
  },

  minimal: ({ theme, flags, paint }) => ({
    padding: 0,
    '&:hover': flags.clickable ? { color: labelBareWord(theme, paint, theme.palette.primary) } : {},
  }),

  default: () => ({}),
};

/** How the text sits: its alignment, weight, casing and overflow behaviour. */
const textLayout = (theme: Theme, flags: LabelStyleFlags): CSSObject => {
  const { srOnly, clickable, align, weight, transform, nowrap, truncate } = flags;

  return {
    display: srOnly ? 'none' : 'inline-flex',
    alignItems: 'center',
    gap: theme.spacing(LABEL_GAP_UNITS),
    transition: theme.transitions.create(['all'], {
      duration: theme.transitions.duration.standard,
    }),
    cursor: clickable ? 'pointer' : 'default',
    textAlign: align,
    fontWeight: fontWeight(weight),
    textTransform: transform,
    whiteSpace: nowrap ? 'nowrap' : 'normal',
    overflow: truncate ? 'hidden' : 'visible',
    textOverflow: truncate ? 'ellipsis' : 'clip',
    position: 'relative' as const,
  };
};

export const labelStyles = (theme: Theme, flags: LabelStyleFlags): CSSObject => {
  const { variant, size, clickable } = flags;
  const paint = paintOf(theme, flags);
  const { role } = paint;

  return {
    ...textLayout(theme, flags),
    ...sizeStyles(theme, size),
    color: labelWord(theme, paint),
    ...(flags.glow && { textShadow: `0 0 ${rem(theme, LABEL_GLOW_BLUR)} ${role ? roleHalo(role, LABEL_ALPHA.glow) : labelTint(theme, paint, LABEL_ALPHA.glow)}` }),
    ...(flags.pulse && {
      animation: `pulse ${LABEL_PULSE.durationMs / 1000}s infinite`,
      '@keyframes pulse': {
        '0%': { opacity: 1 },
        '50%': { opacity: LABEL_PULSE.lowOpacity },
        '100%': { opacity: 1 },
      },
    }),
    ...(flags.ripple && clickable && rippleStyles(theme)),
    ...(SURFACES[variant] ?? SURFACES.default)({ theme, flags, paint }),
  };
};

/** Visually hidden but still read aloud, for the `srOnly` label (the shared box). */
export const SR_ONLY_SX: SxProps<Theme> = VISUALLY_HIDDEN_SX;
