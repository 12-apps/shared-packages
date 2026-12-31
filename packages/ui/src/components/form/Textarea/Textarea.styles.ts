import { keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { fieldEdge } from '../../../tokens/field-edge';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height';
import { glassOf } from '../../../tokens/glass';
import { absoluteInk, controlNeutral } from '../../../tokens/ink';
import { edgeOnPaint, type Paints, roleWordOnPaint, wordOnPaint } from '../../../tokens/painted-ground';
import { rem } from '../../../tokens/relative';
import { type PaintedRole, roleGradient, roleHalo, roleHoverLine, roleLine, roleMark } from '../../../tokens/role-paint';
import { wordHere } from '../../../tokens/words-on-fill';

const glowAnimation = (theme: Theme) => keyframes`
  0% {
    box-shadow: 0 0 ${rem(theme, 5)} currentColor;
  }
  50% {
    box-shadow: 0 0 ${rem(theme, 20)} currentColor, 0 0 ${rem(theme, 30)} currentColor;
  }
  100% {
    box-shadow: 0 0 ${rem(theme, 5)} currentColor;
  }
`;

// Ripple animation for buttons (commented out - not currently used)
// const rippleAnimation = keyframes`
//   0% {
//     transform: scale(0);
//     opacity: 1;
//   }
//   100% {
//     transform: scale(4);
//     opacity: 0;
//   }
// `;

// Float animation for rich text toolbar
export const floatAnimation = (theme: Theme) => keyframes`
  0% {
    transform: translateY(0px);
  }
  50% {
    transform: translateY(${rem(theme, -3)});
  }
  100% {
    transform: translateY(0px);
  }
`;

type ResolvedPalette = PaintedRole & {
  dark: string;
  light: string;
  contrastText: string;
};

type PartialPalette = PaintedRole & { dark?: string; light?: string; contrastText?: string };

// `neutral` is not a MUI palette entry, so it is the controls' neutral tone.
const neutralPalette = (theme: Theme): ResolvedPalette => ({ ...controlNeutral(theme), ink: theme.palette.text.secondary });

// Each slot falls back to the palette's own main, then to primary — a custom
// theme can define main without dark or light.
const pick = (...candidates: Array<string | undefined>): string =>
  candidates.find(Boolean) ?? '';

const withFallbacks = (theme: Theme, palette: PartialPalette): ResolvedPalette => ({
  ...palette,
  main: pick(palette?.main, theme.palette.primary.main),
  dark: pick(palette?.dark, palette?.main, theme.palette.primary.dark),
  light: pick(palette?.light, palette?.main, theme.palette.primary.light),
  contrastText: pick(palette?.contrastText, absoluteInk(theme).white),
});

export const getColorFromTheme = (theme: Theme, color: string): ResolvedPalette => {
  if (color === 'neutral') return neutralPalette(theme);

  const colorMap: Record<string, PartialPalette> = {
    primary: theme.palette.primary,
    secondary: theme.palette.secondary,
    success: theme.palette.success,
    warning: theme.palette.warning,
    info: theme.palette.info,
    danger: theme.palette.error,
  };

  return withFallbacks(theme, colorMap[color] || theme.palette.primary);
};

/** The pane a glass box or label is painted on, at the share of the paper that shows. */
export const paperGlass = (theme: Theme, share: number): string => glassOf({ color: theme.palette.background.paper, share });

/** The shares of the paper a glass box shows: at rest, under the pointer and focused. */
export const GLASS = { rest: 0.1, hover: 0.15, focus: 0.2 } as const;

/** The share a plain box shows under the pointer. At rest and focused it is the paper itself. */
export const HOVER_PAPER = 0.8;

/** Every pane a box paints under its words, which keep one ink through all its states. */
export const boxPaints = (theme: Theme, glass?: boolean, hover: number = HOVER_PAPER): Paints => [
  glass ? Object.values(GLASS).map((share) => paperGlass(theme, share)) : [theme.palette.background.paper, paperGlass(theme, hover)],
];

/** An error's words, on the fill the field stands on or on what a part `paints` over it. */
export const errorWord = (theme: Theme, paints: Paints = []): string => roleWordOnPaint(theme, theme.palette.error, paints);

/** What is typed, on every pane the box `paints`. */
export const typedWord = (theme: Theme, paints: Paints, glass?: boolean): string => {
  const { primary } = theme.palette.text;
  return wordOnPaint(theme, primary, paints, glass ? wordHere(theme, 'primary', paperGlass(theme, GLASS.rest)) : primary);
};

/** The placeholder is a word in the quiet ink at full strength, on every pane the box `paints`. */
export const placeholderWord = (theme: Theme, paints: Paints): CSSObject => ({ color: wordOnPaint(theme, theme.palette.text.secondary, paints), opacity: 1 });

/** The edge of an engaged field, on what the box `paints`: the error's line, else the accent as a mark. */
export const engagedLine = (theme: Theme, accent: PaintedRole, error?: boolean, paints: Paints = []): string => {
  const { error: danger } = theme.palette;
  return error ? edgeOnPaint(theme, roleLine(theme, danger), paints, danger.main) : edgeOnPaint(theme, roleMark(theme, accent), paints, accent.main);
};

/** The edge of a box in error under the pointer. */
export const errorHoverLine = (theme: Theme, paints: Paints): string => edgeOnPaint(theme, roleHoverLine(theme, theme.palette.error), paints, theme.palette.error.dark);

interface FocusRing {
  borderColor: string;
  boxShadow: string;
}

/** A focused field: its 1px edge doubled inside the box, so nothing moves, under a halo that is decoration. */
export const focusRingStyles = (theme: Theme, accent: PaintedRole, error?: boolean, paints?: Paints): FocusRing => {
  const line = engagedLine(theme, accent, error, paints);
  return {
    borderColor: line,
    boxShadow: `inset 0 0 0 ${FIELD_BORDER_WIDTH}px ${line}, 0 0 0 ${rem(theme, 3)} ${roleHalo(error ? theme.palette.error : accent, 0.1)}`,
  };
};

/** The paper inside, and a ring of the accent's own shades where the border is. No word stands on it. */
const gradientRing = (theme: Theme, from: string, to: string): string => {
  const { paper } = theme.palette.background;
  return `${roleGradient(180, paper, paper)} padding-box, ${roleGradient(135, from, to)} border-box`;
};

// glass, gradient and glow are independent flags that each layer styles onto the
// base. Spelled out here rather than inline so the styled() callback keeps one
// branch instead of three.
export const textareaEmphasisStyles = ({
  theme,
  colorPalette,
  glass,
  gradient,
  glow,
  focusRing,
}: {
  theme: Theme;
  colorPalette: ResolvedPalette;
  glass?: boolean;
  gradient?: boolean;
  glow?: boolean;
  /** Each `:focus` below replaces the box's own, so it carries the focus line too. */
  focusRing: FocusRing;
}): CSSObject => {
const glassStyles = glass
  ? {
      backgroundColor: paperGlass(theme, GLASS.rest),
      backdropFilter: `blur(${rem(theme, 20)})`,
      border: `1px solid ${fieldEdge(theme)}`,
      '&:hover': {
        backgroundColor: paperGlass(theme, GLASS.hover),
        backdropFilter: `blur(${rem(theme, 25)})`,
      },
      '&:focus': {
        ...focusRing,
        backgroundColor: paperGlass(theme, GLASS.focus),
        backdropFilter: `blur(${rem(theme, 30)})`,
      },
    }
  : {};

// Gradient border effect
const gradientStyles = gradient
  ? {
      background: gradientRing(theme, colorPalette.main, colorPalette.light),
      border: `${rem(theme, 2)} solid transparent`,
      '&:focus': {
        boxShadow: focusRing.boxShadow,
        background: gradientRing(theme, colorPalette.main, colorPalette.dark),
      },
    }
  : {};

// Glow effect
const glowStyles = glow
  ? {
      animation: `${glowAnimation(theme)} 2s ease-in-out infinite`,
      boxShadow: `0 0 ${rem(theme, 10)} ${roleHalo(colorPalette, 0.3)}`,
    }
  : {};

  return { ...glassStyles, ...gradientStyles, ...glowStyles };
};
