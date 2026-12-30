import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { DEFAULT_FRAME_HEIGHT, FRAME_HEIGHTS } from './Carousel.metrics';
import type { CarouselProps } from './Carousel.types';
import type { PartPaint } from '../../../tokens/page-around';
import { accentFor, rem, sxRem } from '../../../tokens/scales';

type Variant = NonNullable<CarouselProps['variant']>;
type Size = NonNullable<CarouselProps['size']>;
type Color = NonNullable<CarouselProps['color']>;

const SIZES: Record<Size, { height: (theme: Theme) => string; fontSize: (theme: Theme) => string }> = {
  xs: { height: sxRem(FRAME_HEIGHTS.xs), fontSize: sxRem(12) },
  sm: { height: sxRem(FRAME_HEIGHTS.sm), fontSize: sxRem(14) },
  md: { height: sxRem(FRAME_HEIGHTS.md), fontSize: sxRem(16) },
  lg: { height: sxRem(FRAME_HEIGHTS.lg), fontSize: sxRem(18) },
  xl: { height: sxRem(FRAME_HEIGHTS.xl), fontSize: sxRem(20) },
};

const sizeStyles = (size: Size) => SIZES[size] ?? SIZES.md;

/**
 * The frame's box as CSS. A numeric `height`/`width` is design px, drawn
 * through the type scale; an unset height is the documented 400. A numeric
 * height is taken literally; any other falls back to the size preset, since a
 * percentage cannot resolve against an unsized parent here. A string width
 * passes through.
 */
export const frameBox = (
  theme: Theme,
  size: Size,
  height: number | string | undefined,
  width: number | string,
): { width: string; height: string } => ({
  width: typeof width === 'number' ? rem(theme, width) : width,
  height: typeof height === 'number' || height === undefined
    ? rem(theme, height ?? DEFAULT_FRAME_HEIGHT)
    : sizeStyles(size).height(theme),
});

interface ContainerStyleInput {
  theme: Theme;
  variant: Variant;
  size: Size;
  color: Color;
  /** The frame's box, resolved by {@link frameBox}. */
  height: string;
  width: string;
  glow: boolean;
  pulse: boolean;
  glass: boolean;
  gradient: boolean;
}

/** How much of the paper a glass frame paints. */
const glassShare = (glass: boolean): number => (glass ? 0.1 : 0.9);

/** The two ends of a gradient frame's wash. */
const washEnds = (theme: Theme, color: Color): readonly [string, string] => {
  const { light, dark } = accentFor(theme, color);
  return [alpha(light, 0.1), alpha(dark, 0.1)];
};

/** What the frame, and the card of a `cards` slide, paint under a slide's words. */
export const slideGround = (
  theme: Theme,
  { variant, color, glass, gradient }: Pick<ContainerStyleInput, 'variant' | 'color' | 'glass' | 'gradient'>,
): PartPaint => {
  if (variant === 'glass') return { veil: true, paper: [glassShare(glass)] };
  if (variant === 'gradient' && gradient) return { veil: true, layers: [washEnds(theme, color)] };
  return { off: variant !== 'cards' };
};

/**
 * Each variant's own additions to the shared frame. The old switch re-spread the
 * same base, glow and pulse objects in all six arms before adding these; only
 * these differ, so the shared prefix is applied once by `containerStyles`.
 */
const SURFACES: Record<Variant, (input: ContainerStyleInput) => CSSObject> = {
  glass: ({ theme, color, glass }) => ({
    backgroundColor: alpha(theme.palette.background.paper, glassShare(glass)),
    backdropFilter: `blur(${rem(theme, 20)})`,
    border: `1px solid ${alpha(accentFor(theme, color).main, 0.2)}`,
  }),

  gradient: ({ theme, color, gradient }) => ({
    background: gradient
      ? `linear-gradient(135deg, ${washEnds(theme, color).join(', ')})`
      : 'transparent',
  }),

  elevated: ({ theme }) => ({ boxShadow: theme.shadows[8] }),

  minimal: () => ({ border: 'none', boxShadow: 'none' }),

  cards: ({ theme }) => ({ padding: theme.spacing(2) }),

  default: () => ({}),
};

export const containerStyles = (input: ContainerStyleInput): CSSObject => {
  const { theme, variant, color, height, width, glow, pulse } = input;
  const accent = accentFor(theme, color).main;

  return {
    position: 'relative' as const,
    width,
    height,
    overflow: 'hidden',
    borderRadius: theme.spacing(1),
    transition: theme.transitions.create(['all'], {
      duration: theme.transitions.duration.standard,
    }),
    ...(glow && { boxShadow: `0 0 ${rem(theme, 30)} ${alpha(accent, 0.4)}` }),
    ...(pulse && {
      animation: 'pulse 2s infinite',
      '@keyframes pulse': {
        '0%': { boxShadow: `0 0 0 0 ${alpha(accent, 0.4)}` },
        '70%': { boxShadow: `0 0 0 ${rem(theme, 20)} ${alpha(accent, 0)}` },
        '100%': { boxShadow: `0 0 0 0 ${alpha(accent, 0)}` },
      },
    }),
    ...(SURFACES[variant] ?? SURFACES.default)(input),
  };
};

/**
 * What the frame adds once it can be driven: while it can be swiped the page
 * keeps vertical panning and pinch-zoom (the horizontal drag is the carousel's)
 * and a drag selects no text; while it is a tab stop it has a focus ring.
 */
export const interactionSx = (theme: Theme, swipeable: boolean, focusable: boolean): CSSObject => ({
  ...(swipeable && { touchAction: 'pan-y pinch-zoom', userSelect: 'none' }),
  ...(focusable && {
    // The frame's own ring is a two-tone overlay inset from the edge, so it reads
    // against the photo and not only against the page (the slides paint over an outline).
    '&:focus-visible': { outline: 'none' },
    '&:focus-visible::after': {
      content: '""',
      position: 'absolute',
      inset: rem(theme, 6),
      zIndex: 4,
      pointerEvents: 'none',
      borderRadius: theme.spacing(0.5),
      border: `${rem(theme, 2)} solid ${theme.palette.text.primary}`,
      boxShadow: `0 0 0 ${rem(theme, 2)} ${theme.palette.background.paper}, inset 0 0 0 ${rem(theme, 2)} ${theme.palette.background.paper}`,
    },
  }),
});
