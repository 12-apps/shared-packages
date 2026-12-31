import { keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import {
  TOGGLE_FONT_WEIGHT,
  TOGGLE_OUTLINE_BORDER_PX,
  TOGGLE_SELECTED_SHADOW,
  TOGGLE_SIZES,
} from './Toggle.metrics';
import type { FillRole } from '../../../tokens/brand-fill';
import { fieldRadius } from '../../../tokens/field-radius';
import { asFieldSize, fieldBorder, fieldHeight } from '../../../tokens/field-height';
import { controlNeutral } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';
import { toggleColours, type ToggleColours, type ToggleRequest } from '../../../tokens/toggle-paint';
import { heldFocusRing } from '../Button/Button.held';
import { PRESS_RING_WIDTH, pressMark } from '../Button/Button.metrics';

const glowAnimation = (theme: Theme) => keyframes`
  0% { box-shadow: 0 0 ${rem(theme, 5)} currentColor; }
  50% { box-shadow: 0 0 ${rem(theme, 15)} currentColor, 0 0 ${rem(theme, 25)} currentColor; }
  100% { box-shadow: 0 0 ${rem(theme, 5)} currentColor; }
`;

const floatAnimation = (theme: Theme) => keyframes`
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(${rem(theme, -2)}); }
`;

type ToggleRole = ToggleRequest['role'];

/** The role `color` names; one the theme does not know is `primary`. A theme can be handed to us with shades missing, so each falls back to the role's own `main`. */
const toggleRole = (theme: Theme, color: string): ToggleRole => {
  if (color === 'neutral') return controlNeutral(theme);
  const { palette } = theme;
  const roles: Partial<Record<string, FillRole>> = {
    primary: palette.primary,
    secondary: palette.secondary,
    success: palette.success,
    warning: palette.warning,
    info: palette.info,
    danger: palette.error,
  };
  const role = roles[color] ?? palette.primary;
  return { ...role, dark: role.dark ?? role.main, light: role.light ?? role.main };
};

export interface ToggleLook extends Pick<ToggleRequest, 'glass' | 'gradient' | 'glow'> {
  variant?: string;
  color?: string;
}

const VARIANTS: ReadonlySet<string | undefined> = new Set(['outline', 'soft']);

/** Every colour of a Toggle on what lies around it. */
export const coloursOf = (theme: Theme, { variant, color = 'primary', ...effects }: ToggleLook): ToggleColours =>
  toggleColours(theme, { ...effects, color, role: toggleRole(theme, color), variant: VARIANTS.has(variant) ? (variant as ToggleRequest['variant']) : 'default' });

const sizeStyles = (theme: Theme, customSize: string): CSSObject => {
  const size = TOGGLE_SIZES[asFieldSize(customSize)];
  return { padding: rems(theme, ...size.paddingPx), fontSize: rem(theme, size.fontPx) };
};

/** Everything a Toggle draws over its ground lies under its words: the circle, the light across a chosen one and MUI's ripple. */
const UNDER_THE_WORDS = { zIndex: -1 } as const;

const chosenStyles = (theme: Theme, look: ToggleLook, colours: ToggleColours): CSSObject => {
  const { chosen, chosenHover, sweep, chosenEdge, halo, sheen } = colours;
  const lifted = { transform: `translateY(${rem(theme, -2)}) scale(1.02)`, boxShadow: `0 ${rems(theme, 6, 20)} ${halo.lifted}` };
  const glow = { animation: `${glowAnimation(theme)} 2s ease-in-out infinite`, boxShadow: `0 0 ${rem(theme, 15)} ${halo.glow}` };
  const plain = !look.gradient && !look.glow && !VARIANTS.has(look.variant);
  return {
    backgroundColor: chosen.ground,
    color: chosen.ink,
    '&:hover': { backgroundColor: chosenHover.ground, color: chosenHover.ink, ...(plain && lifted), ...(sweep && { backgroundPosition: '100% 100%' }) },
    '&.Mui-disabled': { color: colours.chosenOff },
    ...(look.variant !== 'soft' && !look.glass && { borderColor: chosenEdge }),
    ...(plain && {
      boxShadow: `0 ${rems(theme, TOGGLE_SELECTED_SHADOW.y, TOGGLE_SELECTED_SHADOW.blur)} ${halo.chosen}`,
      '&::after': {
        ...UNDER_THE_WORDS,
        content: '""',
        position: 'absolute',
        inset: 0,
        backgroundImage: sheen,
        pointerEvents: 'none',
      },
    }),
    ...(sweep && {
      backgroundImage: sweep,
      backgroundSize: '200% 200%',
      animation: `${floatAnimation(theme)} 3s ease-in-out infinite`,
      border: 'none',
    }),
    ...(look.glow && glow),
  };
};

/** The line round a Toggle that is not chosen: the variant's own, or a pane's. */
const borderOf = (theme: Theme, { variant, glass }: ToggleLook, { edge, pane }: ToggleColours): string => {
  if (glass) return `1px solid ${pane}`;
  if (variant === 'outline') return `${rem(theme, TOGGLE_OUTLINE_BORDER_PX)} solid ${edge}`;
  return variant === 'soft' ? 'none' : fieldBorder(theme);
};

/**
 * What a Toggle paints in every state. MUI marks a press and the keyboard's focus with a ripple in the label's own ink,
 * which takes the ground towards the word: here a press is a ring inside the edge in that ink, and the focus the ring every Button draws.
 */
export const toggleStyles = (theme: Theme, look: ToggleLook & { size: string }): CSSObject => {
  const colours = coloursOf(theme, look);
  const { rest, hover, edge, circle, halo, off } = colours;
  return {
    textTransform: 'none',
    fontWeight: TOGGLE_FONT_WEIGHT,
    borderRadius: fieldRadius(theme),
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    border: borderOf(theme, look, colours),
    color: rest.ink,
    backgroundColor: rest.ground,
    position: 'relative',
    overflow: 'hidden',
    isolation: 'isolate',
    ...(look.glass && { backdropFilter: `blur(${rem(theme, 20)})` }),

    // A zero-sized circle that grows to fill the button on hover.
    '&::before': {
      ...UNDER_THE_WORDS,
      content: '""',
      position: 'absolute',
      top: '50%',
      left: '50%',
      width: 0,
      height: 0,
      borderRadius: '50%',
      backgroundColor: circle,
      transform: 'translate(-50%, -50%)',
      transition: 'width 0.4s, height 0.4s',
    },

    '&:hover': {
      backgroundColor: hover.ground,
      color: hover.ink,
      borderColor: edge,
      transform: `translateY(${rem(theme, -1)})`,
      boxShadow: `0 ${rems(theme, 4, 8)} ${halo.hover}`,
      animation: `${floatAnimation(theme)} 2s ease-in-out infinite`,

      '&::before': {
        width: '100%',
        height: '100%',
      },
    },

    '&.Mui-disabled': { color: off },
    '&.Mui-selected': chosenStyles(theme, look, colours),
    ...heldFocusRing(theme),

    '&&:active': {
      transform: 'scale(0.98)',
      boxShadow: pressMark(false, rem(theme, PRESS_RING_WIDTH), 'currentColor'),
    },
    '& .MuiTouchRipple-root': { display: 'none' },

    // Size wins over everything above it — its font and horizontal padding; the
    // height is the theme's field height for the size.
    ...sizeStyles(theme, look.size),
    minHeight: fieldHeight(theme, asFieldSize(look.size)),
    paddingTop: 0,
    paddingBottom: 0,
  };
};
