import { keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { fieldEdge } from '../../../tokens/field-edge';
import { resolveFieldEdgeOnAll } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height';
import { glassOf } from '../../../tokens/glass';
import { absoluteInk, controlNeutral } from '../../../tokens/ink';
import { rem } from '../../../tokens/relative';
import { type PaintedRole, roleGradient, roleHalo, roleLine, roleMark, roleWord } from '../../../tokens/role-paint';
import { heldOnFill, wordHere } from '../../../tokens/words-on-fill';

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

/** An error's words, held on the fill the field stands on. */
export const errorWord = (theme: Theme): string => heldOnFill(theme, roleWord(theme.palette.error));

/** The placeholder is a word in the quiet ink at full strength: the theme's on the box's own paper, held on what shows through a glass `pane`. */
export const placeholderWord = (theme: Theme, pane?: string): CSSObject => ({ color: pane ? wordHere(theme, 'secondary', pane) : theme.palette.text.secondary, opacity: 1 });

/** The edge of an engaged field: the error's line, else the accent as a mark. */
export const engagedLine = (theme: Theme, accent: PaintedRole, error?: boolean): string =>
  error ? roleLine(theme, theme.palette.error) : roleMark(theme, accent);

/** The hovered edge of a field in error: the role's darker shade, walked until it clears 3:1 on the paper. */
export const hoveredErrorLine = (theme: Theme): string => resolveFieldEdgeOnAll(theme.palette.error.dark, [theme.palette.background.paper]);

/** A focused field: its 1px edge doubled inside the box, so nothing moves, under a halo that is decoration. */
export const focusRingStyles = (theme: Theme, accent: PaintedRole, error?: boolean): CSSObject => {
  const line = engagedLine(theme, accent, error);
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
  error,
}: {
  theme: Theme;
  colorPalette: ResolvedPalette;
  glass?: boolean;
  gradient?: boolean;
  glow?: boolean;
  error?: boolean;
}): CSSObject => {
// Each `:focus` below replaces the box's own, so it carries the focus line too.
const focusRing = focusRingStyles(theme, colorPalette, error);
const glassStyles = glass
  ? {
      backgroundColor: paperGlass(theme, 0.1),
      backdropFilter: `blur(${rem(theme, 20)})`,
      border: `1px solid ${fieldEdge(theme)}`,
      '&:hover': {
        backgroundColor: paperGlass(theme, 0.15),
        backdropFilter: `blur(${rem(theme, 25)})`,
      },
      '&:focus': {
        ...focusRing,
        backgroundColor: paperGlass(theme, 0.2),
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
