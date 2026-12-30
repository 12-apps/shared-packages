import type { CSSObject, SxProps, Theme } from '@mui/material/styles/index.js';

import { VISUALLY_HIDDEN_SX } from '../../../platform/visually-hidden';
import { LABEL_ALPHA, LABEL_GAP_UNITS, LABEL_GLOW_BLUR, LABEL_PULSE, LABEL_SIZES, LABEL_WEIGHTS } from './Label.metrics';
import type { LabelProps } from './Label.types';
import { glassOf } from '../../../tokens/glass';
import {
  type PaintedRole,
  roleBannerLine,
  roleGradient,
  roleHalo,
  roleLine,
  roleSelectedWord,
  roleWash,
  roleWord,
  roleWordOnWash,
} from '../../../tokens/role-paint';
import { accentFor, rem } from '../../../tokens/scales';
import { heldOnFill, wordHere } from '../../../tokens/words-on-fill';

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

/** The role as the word of a label tinted with `share` of it: what lies around the label shows through the tint. */
const tintedWord = (theme: Theme, role: PaintedRole, share: number): string =>
  heldOnFill(theme, roleWordOnWash(theme, role, share), roleWash(role, share));

/**
 * The text colour, which error and disabled override before the palette is
 * consulted at all. Resolved once and threaded through — the variant styles
 * read it up to four times each.
 */
export const textColor = (theme: Theme, flags: LabelStyleFlags): string => {
  const role = roleOf(theme, flags);
  if (role) {
    // A `filled` label's word stands on the role's own tint, any other on what lies around it.
    return flags.variant === 'filled' ? tintedWord(theme, role, LABEL_ALPHA.filled) : heldOnFill(theme, roleWord(role));
  }
  return flags.disabled ? theme.palette.text.disabled : wordHere(theme, 'primary');
};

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
  /** The role the label speaks in, if any. */
  role?: PaintedRole;
  /** The label's faint ground: its role's tint, or its ink at `share`. */
  tint: (share: number) => string;
  /** The resolved text colour. */
  ink: string;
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
  filled: ({ theme, flags, role, tint, ink }) => ({
    backgroundColor: tint(LABEL_ALPHA.filled),
    borderRadius: theme.spacing(LABEL_GAP_UNITS),
    '&:hover': flags.clickable ? { color: role ? tintedWord(theme, role, 0.15) : ink, backgroundColor: tint(0.15) } : {},
  }),

  outlined: ({ theme, flags, role, tint, ink }) => ({
    border: `1px solid ${role ? roleBannerLine(role, LABEL_ALPHA.outline) : tint(LABEL_ALPHA.outline)}`,
    borderRadius: theme.spacing(LABEL_GAP_UNITS),
    '&:hover': flags.clickable
      ? {
          color: role ? tintedWord(theme, role, 0.05) : ink,
          borderColor: role ? roleLine(theme, role) : ink,
          backgroundColor: tint(0.05),
        }
      : {},
  }),

  glass: ({ theme, flags }) => ({
    backgroundColor: glassOf({ color: theme.palette.background.paper, share: LABEL_ALPHA.glass }),
    backdropFilter: `blur(${rem(theme, 10)})`,
    border: `1px solid ${glassOf({ color: theme.palette.divider, share: LABEL_ALPHA.glassBorder })}`,
    borderRadius: theme.spacing(LABEL_GAP_UNITS),
    '&:hover': flags.clickable
      ? {
          backgroundColor: glassOf({ color: theme.palette.background.paper, share: 0.15 }),
          borderColor: roleBannerLine(theme.palette.primary, 0.3),
        }
      : {},
  }),

  gradient: ({ theme, flags }) => {
    // `neutral` has no accent of its own in the gradient; it borrows primary,
    // which is what this branch already did before the vocabulary was named.
    const role = accentFor(theme, flags.color === 'neutral' ? 'primary' : flags.color);
    // The gradient paints the glyphs themselves rather than the box behind them, so every stop is a word.
    const [from, to] = [roleWord(role), roleSelectedWord(role)].map((word) => heldOnFill(theme, word)) as [string, string];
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

  minimal: ({ theme, flags }) => ({
    padding: 0,
    '&:hover': flags.clickable ? { color: heldOnFill(theme, roleWord(theme.palette.primary)) } : {},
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
  const color = textColor(theme, flags);
  const role = roleOf(theme, flags);
  const tint = (share: number): string => (role ? roleWash(role, share) : glassOf({ color, share }));

  return {
    ...textLayout(theme, flags),
    ...sizeStyles(theme, size),
    color,
    ...(flags.glow && { textShadow: `0 0 ${rem(theme, LABEL_GLOW_BLUR)} ${role ? roleHalo(role, LABEL_ALPHA.glow) : tint(LABEL_ALPHA.glow)}` }),
    ...(flags.pulse && {
      animation: `pulse ${LABEL_PULSE.durationMs / 1000}s infinite`,
      '@keyframes pulse': {
        '0%': { opacity: 1 },
        '50%': { opacity: LABEL_PULSE.lowOpacity },
        '100%': { opacity: 1 },
      },
    }),
    ...(flags.ripple && clickable && rippleStyles(theme)),
    ...(SURFACES[variant] ?? SURFACES.default)({ theme, flags, role, tint, ink: color }),
  };
};

/** Visually hidden but still read aloud, for the `srOnly` label (the shared box). */
export const SR_ONLY_SX: SxProps<Theme> = VISUALLY_HIDDEN_SX;
