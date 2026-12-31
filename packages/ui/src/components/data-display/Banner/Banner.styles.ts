import { keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { BannerVariant } from './Banner.types';
import { pointerInkStyles } from '../Alert/Alert.ink';
import { ACTIVE } from '../Alert/Alert.metrics';
import type { Notice } from '../../../tokens/notice';
import { rem } from '../../../tokens/relative';

// Animations
export const fadeInSlide = (theme: Theme) => keyframes`
  from {
    opacity: 0;
    transform: translateY(${rem(theme, -10)});
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

const pulseAnimation = (theme: Theme) => keyframes`
  0% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 0.7;
  }
  70% {
    box-shadow: 0 0 0 ${rem(theme, 8)} currentColor;
    opacity: 0;
  }
  100% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 0;
  }
`;

export const getVariantColor = (theme: Theme, variant: BannerVariant) => {
  const colorMap = {
    info: theme.palette.info,
    success: theme.palette.success,
    warning: theme.palette.warning,
    critical: theme.palette.error,
  };
  return colorMap[variant];
};

/** The parts that do not simply inherit the root's word ink. */
const BANNER_PARTS = { mark: '& .banner-icon', close: '& .banner-dismiss' } as const;

/** The dismiss button: an ink and a wash only, no spin. */
const bannerDismissStyles = (theme: Theme, { inks, controlWash }: Notice): CSSObject => ({
  marginLeft: theme.spacing(1),
  flexShrink: 0,

  // An ink and a wash only: the dismiss used to spin 90deg, which drew the
  // eye to the way out rather than to the message. Same fix as `Alert`'s
  // close button, which is the sibling surface (FUT-1458). The ink is the one
  // held on the hovered banner, which a pointer on the button always is.
  // The class said again outranks the banner's own hover. `&&&` cannot: `&` is
  // the banner AND this class here, and three of those name no element.
  '&.banner-dismiss.banner-dismiss:hover': {
    color: inks.hover.control,
    backgroundColor: controlWash,
  },

  '&.banner-dismiss.banner-dismiss:focus-visible': {
    color: inks.hover.control,
    // The button's own ink, as the Alert's: `notice.ring` is held on what is AROUND the notice, and this is in it.
    outline: `${rem(theme, 2)} solid currentColor`,
    outlineOffset: rem(theme, 2),
  },
});

export const bannerPartStyles = (theme: Theme, notice: Notice): CSSObject => ({
  // Icon container
  '.banner-icon': {
    flexShrink: 0,
    marginTop: theme.spacing(0.25),
    fontSize: rem(theme, 20),
    display: 'flex',
    alignItems: 'center',
    position: 'relative',
    // The halo stays UNDER the mark, whose colour is calculated on it.
    isolation: 'isolate',

    '&::before': {
      content: '""',
      zIndex: -1,
      position: 'absolute',
      inset: rem(theme, -4),
      borderRadius: '50%',
      background: notice.controlWash,
      animation: `${pulseAnimation(theme)} 3s infinite`,
    },
  },

  // The icon and the sentence: one row on every width (FUT-6973).
  '.banner-main': {
    display: 'flex',
    alignItems: 'flex-start',
    gap: theme.spacing(1.5),
    flex: 1,
    minWidth: 0,
  },

  // Content area
  '.banner-content': {
    flex: 1,
    minWidth: 0, // Prevents flex item overflow
  },

  // Title styles
  '.banner-title': {
    fontWeight: 600,
    fontSize: rem(theme, 16),
    lineHeight: 1.4,
    marginBottom: theme.spacing(0.5),
    color: 'inherit',
  },

  // Description styles
  '.banner-description': {
    fontSize: rem(theme, 14),
    lineHeight: 1.5,
  },

  // Actions area
  '.banner-actions': {
    display: 'flex',
    flexShrink: 0,
    gap: theme.spacing(1),
    alignItems: 'center',

    [theme.breakpoints.up('sm')]: {
      marginLeft: theme.spacing(2),
    },
  },

  '.banner-dismiss': bannerDismissStyles(theme, notice),
});

/**
 * The pointer states, from `Alert`'s own table.
 *
 * Banner had NO hover at all — measured ΔE76 0.00 on every variant in both
 * modes — so moving between the two surfaces gave feedback on one and silence
 * on the other. They are the same kind of thing and now answer a pointer the
 * same way.
 *
 * Neither block may declare `transition`: `:active` under a mouse always
 * implies `:hover`, so a shorthand here would outrank the root's and reset the
 * opacity fade the press is built on.
 */
/** The same flat inset tint `Alert` paints; see `ACTIVE` for why it is a layer. */
const tint = (layer: string): string => `inset 0 0 0 100vmax ${layer}`;

export const bannerPointerStates = (notice: Notice): CSSObject => {
  // The tint moves the surface toward the ink's side; each state has the inks
  // that hold under it (FUT-4519, as FUT-4506 did for the Alert).
  const ink = pointerInkStyles(notice, BANNER_PARTS);
  return {
    ...ink.rest,

    '&:hover': {
      boxShadow: tint(notice.shade.hover),
      ...ink.hover,
    },

    // The `:not(:has(…))` names CONTROLS, not any descendant: `:active` matches
    // an ancestor of whatever is pressed, so without it pressing the dismiss or
    // an action dimmed the message that owns it. Excluding `:has(:active)`
    // wholesale does not work — pressing the TEXT makes that text `:active` too,
    // so the guard matched on every press and the state never fired.
    '&:active:not(:has(button:active, a:active, [role="button"]:active))': {
      boxShadow: tint(notice.shade.press),
      transition: 'none',
      ...ink.press,
    },
  };
};

/** The seconds the tint takes easing back, shared with `Alert`. */
export const BANNER_TINT_S = ACTIVE.ms / 1000;
