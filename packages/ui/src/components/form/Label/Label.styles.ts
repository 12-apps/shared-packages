import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, SxProps, Theme } from '@mui/material/styles/index.js';

import { VISUALLY_HIDDEN_SX } from '../../../platform/visually-hidden';
import { LABEL_ALPHA, LABEL_GAP_UNITS, LABEL_GLOW_BLUR, LABEL_PULSE, LABEL_SIZES, LABEL_WEIGHTS } from './Label.metrics';
import type { LabelProps } from './Label.types';
import { tintOf } from '../../../tokens/declared-role';
import { roleRun } from '../../../tokens/role-run';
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

/**
 * The text colour, which error and disabled override before the palette is
 * consulted at all. Resolved once and threaded through — the variant styles
 * read it up to four times each.
 */
export const textColor = (theme: Theme, flags: LabelStyleFlags): string => {
  if (flags.error) return theme.palette.error.main;
  if (flags.disabled) return theme.palette.text.disabled;
  if (flags.color === 'neutral') return theme.palette.text.primary;
  return accentFor(theme, flags.color).main;
};

/** The ripple that expands from the centre on press, for clickable labels. */
const rippleStyles = (theme: Theme): CSSObject => ({
  overflow: 'hidden',
  '&::after': {
    content: '""',
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 0,
    height: 0,
    borderRadius: '50%',
    backgroundColor: alpha(tintOf(theme.palette.primary), 0.3),
    transform: 'translate(-50%, -50%)',
    transition: 'width 0.6s, height 0.6s',
  },
  '&:active::after': { width: '300%', height: '300%' },
});

interface SurfaceInput {
  theme: Theme;
  flags: LabelStyleFlags;
  /** The resolved text colour, or the primary accent when it resolves to none. */
  accent: string;
  /** What the washes are laid from. */
  wash: string;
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
  filled: ({ theme, flags, wash }) => ({
    backgroundColor: alpha(wash, LABEL_ALPHA.filled),
    borderRadius: theme.spacing(LABEL_GAP_UNITS),
    '&:hover': flags.clickable ? { backgroundColor: alpha(wash, 0.15) } : {},
  }),

  outlined: ({ theme, flags, accent, wash }) => ({
    border: `1px solid ${alpha(accent, LABEL_ALPHA.outline)}`,
    borderRadius: theme.spacing(LABEL_GAP_UNITS),
    '&:hover': flags.clickable
      ? { borderColor: accent, backgroundColor: alpha(wash, 0.05) }
      : {},
  }),

  glass: ({ theme, flags }) => ({
    backgroundColor: alpha(theme.palette.background.paper, LABEL_ALPHA.glass),
    backdropFilter: `blur(${rem(theme, 10)})`,
    border: `1px solid ${alpha(theme.palette.divider, LABEL_ALPHA.glassBorder)}`,
    borderRadius: theme.spacing(LABEL_GAP_UNITS),
    '&:hover': flags.clickable
      ? {
          backgroundColor: alpha(theme.palette.background.paper, 0.15),
          borderColor: alpha(theme.palette.primary.main, 0.3),
        }
      : {},
  }),

  gradient: ({ theme, flags }) => {
    // `neutral` has no accent of its own in the gradient; it borrows primary,
    // which is what this branch already did before the vocabulary was named.
    const accent = accentFor(theme, flags.color === 'neutral' ? 'primary' : flags.color);
    // The gradient paints the glyphs themselves rather than the box behind them.
    const clip = {
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      backgroundClip: 'text',
    };

    return {
      background: `linear-gradient(135deg, ${roleRun(theme, accent, ['light', 'main'], { as: 'text' }).join(', ')})`,
      ...clip,
      '&:hover': flags.clickable
        ? {
            background: `linear-gradient(135deg, ${roleRun(theme, accent, ['main', 'dark'], { as: 'text' }).join(', ')})`,
            ...clip,
          }
        : {},
    };
  },

  minimal: ({ theme, flags }) => ({
    padding: 0,
    '&:hover': flags.clickable ? { color: theme.palette.primary.main } : {},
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

/** What a label's wash is laid from: its colour as typed, where the theme moved it to be read as text. */
const washColor = (theme: Theme, flags: LabelStyleFlags): string => {
  if (flags.error) return tintOf(theme.palette.error);
  if (flags.disabled || flags.color === 'neutral') return textColor(theme, flags);
  return tintOf(accentFor(theme, flags.color));
};

export const labelStyles = (theme: Theme, flags: LabelStyleFlags): CSSObject => {
  const { variant, size, clickable } = flags;
  const color = textColor(theme, flags);
  const accent = color || theme.palette.primary.main;

  return {
    ...textLayout(theme, flags),
    ...sizeStyles(theme, size),
    color,
    ...(flags.glow && { textShadow: `0 0 ${rem(theme, LABEL_GLOW_BLUR)} ${alpha(accent, LABEL_ALPHA.glow)}` }),
    ...(flags.pulse && {
      animation: `pulse ${LABEL_PULSE.durationMs / 1000}s infinite`,
      '@keyframes pulse': {
        '0%': { opacity: 1 },
        '50%': { opacity: LABEL_PULSE.lowOpacity },
        '100%': { opacity: 1 },
      },
    }),
    ...(flags.ripple && clickable && rippleStyles(theme)),
    ...(SURFACES[variant] ?? SURFACES.default)({ theme, flags, accent, wash: washColor(theme, flags) }),
  };
};

/** Visually hidden but still read aloud, for the `srOnly` label (the shared box). */
export const SR_ONLY_SX: SxProps<Theme> = VISUALLY_HIDDEN_SX;
