import { alpha, keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, PaletteColor, Theme } from '@mui/material/styles/index.js';

import {
  TOGGLE_FONT_WEIGHT,
  TOGGLE_OUTLINE_BORDER_PX,
  TOGGLE_SELECTED_SHADOW,
  TOGGLE_SIZES,
  TOGGLE_SOFT_WASH,
} from './Toggle.metrics';
import { themeContrast } from '../../../tokens/contrast';
import { fieldRadius } from '../../../tokens/field-radius';
import { asFieldSize, fieldBorder, fieldHeight } from '../../../tokens/field-height';
import { holdContrast, pageGrounds, softOnGrounds, washUnder } from '../../../tokens/hold-contrast';
import { type DeclaredRole, tintOf, tintStep } from '../../../tokens/declared-role';
import { onSurface, pageAround } from '../../../tokens/page-around';
import { absoluteInk, controlNeutral, sheen } from '../../../tokens/ink';
import { roleInk, solidRole, stopsOf } from '../../../tokens/palette-role';
import { rem, rems } from '../../../tokens/relative';
import type { Ground } from '../../../tokens/surface-theme';

const glowAnimation = (theme: Theme) => keyframes`
  0% { box-shadow: 0 0 ${rem(theme, 5)} currentColor; }
  50% { box-shadow: 0 0 ${rem(theme, 15)} currentColor, 0 0 ${rem(theme, 25)} currentColor; }
  100% { box-shadow: 0 0 ${rem(theme, 5)} currentColor; }
`;

const floatAnimation = (theme: Theme) => keyframes`
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(${rem(theme, -2)}); }
`;

interface TogglePalette {
  main: string;
  dark: string;
  light: string;
  contrastText: string;
  hover?: string;
  declared?: DeclaredRole;
}

const neutralPalette = (theme: Theme): TogglePalette => controlNeutral(theme);

// A theme can be handed to us with shades missing, so each one falls back through
// the palette's own main colour before reaching for primary.
const shade = (
  palette: PaletteColor | undefined,
  key: 'dark' | 'light',
  fallback: PaletteColor,
): string => palette?.[key] || palette?.main || fallback[key];

export const getColorFromTheme = (theme: Theme, color: string): TogglePalette => {
  if (color === 'neutral') return neutralPalette(theme);

  const colorMap: Record<string, PaletteColor> = {
    primary: theme.palette.primary,
    secondary: theme.palette.secondary,
    success: theme.palette.success,
    warning: theme.palette.warning,
    info: theme.palette.info,
    danger: theme.palette.error,
  };

  const fallback = theme.palette.primary;
  const palette = colorMap[color] || fallback;

  return {
    main: palette?.main || fallback.main,
    dark: shade(palette, 'dark', fallback),
    light: shade(palette, 'light', fallback),
    contrastText: palette?.contrastText || absoluteInk(theme).white,
    hover: palette?.hover,
    declared: palette?.declared,
  };
};

const sizeStyles = (theme: Theme, customSize: string): CSSObject => {
  const size = TOGGLE_SIZES[asFieldSize(customSize)];
  return { padding: rems(theme, ...size.paddingPx), fontSize: rem(theme, size.fontPx) };
};

/** A soft toggle: the role on its own tint, and held where the theme states grounds that are not the page. */
const softLook = (around: Theme, palette: TogglePalette, share: number): CSSObject => {
  const theme = onSurface(around);
  const tint = tintOf(palette);
  if (!theme.heldOn) return { backgroundColor: alpha(tint, share), color: palette.main };
  const { ink, washes } = softOnGrounds(palette.main, tint, [share], theme, themeContrast(theme).text, absoluteInk(theme));
  return { backgroundColor: washes.map((wash) => alpha(wash.color, wash.share))[0], color: ink };
};

/** An outline toggle's words: held on the bare fill of a Box, its wash there being laid away from them ({@link hoverWash}). */
const outlineInk = (around: Theme, palette: TogglePalette): string => {
  const theme = onSurface(around);
  return theme === around ? roleInk(theme, palette) : holdContrast(palette.main, pageGrounds(theme), themeContrast(theme).text, absoluteInk(theme));
};

/** The hover wash of a toggle that is off: the role's tint on the page, and away from the words in `ink` on other grounds. */
const hoverWash = (around: Theme, palette: TogglePalette, ink: string): string => {
  const theme = onSurface(around);
  const typed = { color: tintOf(palette), share: 0.08 };
  const { color, share } = theme.heldOn ? washUnder(ink, typed, theme, absoluteInk(theme)) : typed;
  return alpha(color, share);
};

/** A selected soft toggle hovered on grounds that are not the page: MUI's own wash there is laid towards the words, so it is turned away from them. */
const softHover = (around: Theme, palette: TogglePalette): CSSObject => {
  const theme = onSurface(around);
  if (!theme.heldOn) return {};
  const { ink } = softOnGrounds(palette.main, tintOf(palette), [], theme, themeContrast(theme).text, absoluteInk(theme));
  const { action } = theme.palette;
  const typed = { color: (pageAround(theme) ?? theme).palette.text.primary, share: action.selectedOpacity + action.hoverOpacity };
  const { color, share } = washUnder(ink, typed, theme, absoluteInk(theme));
  return { '&:hover': { backgroundColor: alpha(color, share) } };
};

/** The selected fill and the ink on it, calculated for this theme's grounds. */
const selectedFill = (theme: Theme, palette: TogglePalette): CSSObject => {
  const { main, contrastText } = solidRole(theme, palette);
  return { backgroundColor: main, color: contrastText };
};

export const baseStyles = (
  theme: Theme,
  colorPalette: TogglePalette,
  customSize: string,
  ink: string = theme.palette.text.primary,
): CSSObject => ({
  textTransform: 'none',
  fontWeight: TOGGLE_FONT_WEIGHT,
  borderRadius: fieldRadius(theme),
  transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
  border: fieldBorder(theme),
  color: theme.palette.text.primary,
  backgroundColor: 'transparent',
  position: 'relative',
  overflow: 'hidden',

  // A zero-sized circle that grows to fill the button on hover.
  '&::before': {
    content: '""',
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 0,
    height: 0,
    borderRadius: '50%',
    backgroundColor: alpha(tintOf(colorPalette), 0.2),
    transform: 'translate(-50%, -50%)',
    transition: 'width 0.4s, height 0.4s',
  },

  '&:hover': {
    backgroundColor: hoverWash(theme, colorPalette, ink),
    borderColor: colorPalette.main,
    transform: `translateY(${rem(theme, -1)})`,
    boxShadow: `0 ${rems(theme, 4, 8)} ${alpha(colorPalette.main, 0.15)}`,
    animation: `${floatAnimation(theme)} 2s ease-in-out infinite`,

    '&::before': {
      width: '100%',
      height: '100%',
    },
  },

  '&:active': {
    transform: 'scale(0.98)',
  },

  '&.Mui-selected': {
    ...selectedFill(theme, colorPalette),
    borderColor: solidRole(theme, colorPalette).main,
    boxShadow: `0 ${rems(theme, TOGGLE_SELECTED_SHADOW.y, TOGGLE_SELECTED_SHADOW.blur)} ${alpha(solidRole(theme, colorPalette).main, TOGGLE_SELECTED_SHADOW.alpha)}`,

    '&::after': {
      content: '""',
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: `linear-gradient(135deg, transparent, ${sheen(theme, 0.1)})`,
      pointerEvents: 'none',
    },

    '&:hover': {
      backgroundColor: solidRole(theme, colorPalette).hover,
      transform: `translateY(${rem(theme, -2)}) scale(1.02)`,
      boxShadow: `0 ${rems(theme, 6, 20)} ${alpha(colorPalette.main, 0.4)}`,
    },
  },

  // Size wins over everything above it — its font and horizontal padding; the
  // height is the theme's field height for the size.
  ...sizeStyles(theme, customSize),
  minHeight: fieldHeight(theme, asFieldSize(customSize)),
  paddingTop: 0,
  paddingBottom: 0,
});

export const variantStyles = (
  theme: Theme,
  customVariant: string | undefined,
  colorPalette: TogglePalette,
): CSSObject => {
  switch (customVariant) {
    case 'outline':
      return {
        backgroundColor: 'transparent',
        border: `${rem(theme, TOGGLE_OUTLINE_BORDER_PX)} solid ${colorPalette.main}`,
        color: outlineInk(theme, colorPalette),

        '&.Mui-selected': {
          ...selectedFill(theme, colorPalette),
          // This block replaces the base's, its hover included: without one, MUI's
          // grey wash took the place of the fill under the fill's ink.
          '&:hover': { backgroundColor: solidRole(theme, colorPalette).hover },
        },
      };
    case 'soft':
      return {
        ...softLook(theme, colorPalette, TOGGLE_SOFT_WASH.rest),
        border: 'none',
        // The disabled text is held on the grounds with the wash as typed on them.
        '&.Mui-disabled': { backgroundColor: alpha(tintOf(colorPalette), TOGGLE_SOFT_WASH.rest) },

        '&.Mui-selected': {
          ...softLook(theme, colorPalette, TOGGLE_SOFT_WASH.selected),
          ...softHover(theme, colorPalette),
        },
      };
    default:
      return {};
  }
};

interface ToggleEffects {
  glass?: boolean;
  gradient?: boolean;
  glow?: boolean;
}

/** The gradient's three stops, and the one ink that reads on all of them. */
const stopsFor = (theme: Theme, palette: TogglePalette): ReturnType<typeof stopsOf> => {
  const { main, contrastText, hover } = solidRole(theme, palette);
  return stopsOf(theme, [palette.light, main, hover], contrastText, absoluteInk(theme));
};

/** The ground of what a toggle holds: its fill while chosen; null for one that shows what is behind it. */
export const toggleGround = (theme: Theme, { variant, color, selected, gradient }: { variant: string; color: string; selected?: boolean; gradient: boolean }): Ground | null => {
  if (!selected) return null;
  const palette = getColorFromTheme(theme, color);
  const { main, hover } = solidRole(theme, palette);
  if (gradient) return { fills: stopsFor(theme, palette).fills, typed: [tintStep(palette, 'light'), tintOf(palette), hover] };
  return variant === 'soft' ? null : { fills: [main], typed: [tintOf(palette)] };
};

const selectedStops = (theme: Theme, palette: TogglePalette): CSSObject => {
  const { ink, fills } = stopsFor(theme, palette);
  return { background: `linear-gradient(135deg, ${fills.join(', ')})`, color: ink };
};

// gradient and glow both target `.Mui-selected`; with both on, the later spread
// wins, so glow's animation replaces gradient's.
export const effectStyles = (
  theme: Theme,
  colorPalette: TogglePalette,
  { glass, gradient, glow }: ToggleEffects,
): CSSObject => ({
  ...(glass && {
    backgroundColor: alpha(theme.palette.background.paper, 0.1),
    backdropFilter: `blur(${rem(theme, 20)})`,
    border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
  }),

  ...(gradient && {
    '&.Mui-selected': {
      ...selectedStops(theme, colorPalette),
      backgroundSize: '200% 200%',
      animation: `${floatAnimation(theme)} 3s ease-in-out infinite`,
      border: 'none',

      '&:hover': {
        backgroundPosition: '100% 100%',
      },
    },
  }),

  ...(glow && {
    '&.Mui-selected': {
      animation: `${glowAnimation(theme)} 2s ease-in-out infinite`,
      boxShadow: `0 0 ${rem(theme, 15)} ${alpha(colorPalette.main, 0.6)}`,
    },
  }),
});
