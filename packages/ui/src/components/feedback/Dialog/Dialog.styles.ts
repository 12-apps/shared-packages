import type { SxProps, Theme } from '@mui/material/styles/index.js';
import { alpha, keyframes } from '@mui/material/styles/index.js';

import type { DialogBorderRadius, DialogShape, DialogSize } from './Dialog.base';
import {
  DIALOG_BACKDROP,
  DIALOG_BORDER_WIDTH,
  DIALOG_GLASS,
  DIALOG_GLOW,
  DIALOG_GRADIENT,
  DIALOG_MARGIN_UNITS,
  DIALOG_MAX_WIDTH,
  DIALOG_PULSE,
  DIALOG_RADIUS_UNITS,
  DIALOG_SHEET,
  DIALOG_WIDTH_PERCENT,
} from './Dialog.metrics';
import { scrim, shadowInk } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';
import { dynamicViewportHeight } from '../../../utils/viewport';
import { DIALOG_ELEVATION, PLAIN_PAPER, raisedEdge } from '../../../utils/raised-paper';

/**
 * Paper/backdrop styling for the Dialog component (FUT-181 gate cleanup):
 * pure helpers so `Dialog.tsx` stays within the size/complexity budget.
 *
 * Every number comes from `Dialog.metrics.ts`, which the native renderer reads
 * too — so a paper cannot be 800px wide on one side and 780 on the other.
 */

// Define pulse animation — a function of the theme so the ring's spread follows the type scale.
const pulseAnimation = (theme: Theme) => keyframes`
  0% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 1;
  }
  70% {
    box-shadow: 0 0 0 ${rem(theme, DIALOG_PULSE.spread)} currentColor;
    opacity: 0;
  }
  100% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 0;
  }
`;

/** Style toggles that shape the dialog paper (extracted so each fn stays small). */
interface VariantStyleOptions {
  /** The shape drawn: a `side-panel` arrives here already resolved by width. */
  variant: DialogShape;
  size: DialogSize;
  borderRadius: DialogBorderRadius;
  glass: boolean;
  gradient: boolean;
  glow: boolean;
  pulse: boolean;
}

function borderRadiusOf(theme: Theme, borderRadius: VariantStyleOptions['borderRadius']) {
  const units = DIALOG_RADIUS_UNITS[borderRadius] ?? DIALOG_RADIUS_UNITS.lg;
  // `none` is a bare 0 rather than `spacing(0)`, as this has always written it.
  return units === 0 ? '0' : theme.spacing(units);
}

function maxWidthOf(theme: Theme, size: VariantStyleOptions['size']): string {
  return rem(theme, DIALOG_MAX_WIDTH[size] ?? DIALOG_MAX_WIDTH.md);
}

function baseStylesOf(theme: Theme, opts: VariantStyleOptions) {
  return {
    ...PLAIN_PAPER,
    borderRadius: borderRadiusOf(theme, opts.borderRadius),
    maxWidth: maxWidthOf(theme, opts.size),
    width: `${DIALOG_WIDTH_PERCENT}vw`,
    margin: theme.spacing(DIALOG_MARGIN_UNITS),
    transition: theme.transitions.create(
      ['box-shadow', 'background-color', 'backdrop-filter'],
      { duration: theme.transitions.duration.standard },
    ),
  };
}

function glowStylesOf(theme: Theme, glow: boolean) {
  return glow
    ? {
        boxShadow: `${rems(theme, 0, 0, DIALOG_GLOW.blurRadius)} ${alpha(theme.palette.primary.main, DIALOG_GLOW.alpha)}`,
      }
    : {};
}

function pulseStylesOf(theme: Theme, pulse: boolean) {
  if (!pulse) return {};
  return {
    position: 'relative' as const,
    '&::after': {
      content: '""',
      position: 'absolute' as const,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      borderRadius: 'inherit',
      backgroundColor: theme.palette.primary.main,
      opacity: DIALOG_PULSE.alpha,
      animation: `${pulseAnimation(theme)} ${DIALOG_PULSE.durationMs / 1000}s infinite`,
      pointerEvents: 'none' as const,
      zIndex: DIALOG_PULSE.zIndex,
    },
  };
}

/** The default variant's paper: optional gradient/glass over the base styles. */
function defaultVariantStyles(theme: Theme, opts: VariantStyleOptions) {
  const gradientStyles = opts.gradient
    ? {
        background: `linear-gradient(${DIALOG_GRADIENT.angleDeg}deg, ${alpha(theme.palette.primary.main, DIALOG_GRADIENT.stopAlpha)}, ${alpha(theme.palette.secondary.main, DIALOG_GRADIENT.stopAlpha)})`,
        backdropFilter: `blur(${rem(theme, DIALOG_GRADIENT.blurPx)})`,
      }
    : {};
  return {
    ...gradientStyles,
    backgroundColor: opts.glass
      ? alpha(theme.palette.background.paper, DIALOG_GLASS.backgroundAlpha)
      : theme.palette.background.paper,
    backdropFilter: opts.glass ? `blur(${rem(theme, DIALOG_GLASS.blurPx)})` : 'none',
    border: opts.glass
      ? `${DIALOG_BORDER_WIDTH}px solid ${alpha(theme.palette.primary.main, DIALOG_GLASS.borderAlpha)}`
      : 'none',
  };
}

/**
 * The paper never grows an outline of its own — same as `.MuiDialog-container`
 * (`outline: 0`, unconditionally, in MUI's own `Dialog.js`). It matters once
 * `focusDialogOnEntered` (FUT-2696) falls back to focusing the paper itself: a
 * browser's default `:focus`/`:focus-visible` ring is drawn OUTSIDE the box
 * model — it never resizes a box or shifts a sibling — but this keeps the
 * paper visually identical whether or not that fallback ever fires, rather
 * than relying on that guarantee.
 */
const NO_FOCUS_OUTLINE = { outline: 0 } as const;

/**
 * The paper's edge by night, in place of no outline. The whole screen needs
 * none drawn; a `gradient` never had MUI's wash.
 */
const edgeOf = (theme: Theme, opts: { drawn?: boolean; gradient?: boolean } = {}) => ({
  ...NO_FOCUS_OUTLINE,
  ...(opts.gradient ? {} : raisedEdge(theme, DIALOG_ELEVATION, opts)),
});

/** What a sheet flush with the screen's foot is, whichever variant draws it. */
const EDGE_WIDTH = { width: '100%', maxWidth: '100%' } as const;
/** Clears the home indicator; 0 where there is none. */
const SAFE_AREA_BOTTOM = 'env(safe-area-inset-bottom, 0px)';

/**
 * `bottom-sheet` below the theme's `sm` (FUT-4807): the default paper goes flush
 * with the side and bottom edges, at any `size`, with square bottom corners.
 *
 * An emotion media rule is written after the caller's plain `sx` and so beats
 * it. That is why this never names `maxHeight` or a top corner, which callers
 * set, and why the safe-area padding sits in `:where()`, which any caller
 * padding outranks. The top margin is named so that a caller's margin
 * shorthand cannot lift the sheet off the foot.
 *
 * Under `scroll="body"` the paper is an inline box in a scrolling page, and
 * MUI narrows it with a two-class rule; `verticalAlign` is what stands it on
 * the foot there, and the gap above is a length, as `auto` is 0 on an inline box.
 */
function phoneFlushStyles(theme: Theme) {
  return {
    [theme.breakpoints.down('sm')]: {
      ...EDGE_WIDTH,
      marginTop: 'auto',
      marginLeft: 0,
      marginRight: 0,
      marginBottom: 0,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      '*:where(&)': { paddingBottom: SAFE_AREA_BOTTOM },
      '&.MuiDialog-paperScrollBody': {
        ...EDGE_WIDTH,
        // Without a border-box reset, 100% plus a caller's padding wraps to the top.
        boxSizing: 'border-box',
        marginTop: theme.spacing(DIALOG_MARGIN_UNITS),
        marginLeft: 0,
        marginRight: 0,
        marginBottom: 0,
        verticalAlign: 'bottom',
      },
    },
  };
}

/**
 * `side-panel` below 900px: the bottom Drawer's paper, edge to edge. Only its
 * top corners round; it grows to `DIALOG_SHEET.topGapUnits` short of the top
 * and scrolls past that; its bottom clears the home indicator
 * (`env(safe-area-inset-bottom)`, 0 where there is none).
 */
function sheetStylesOf(theme: Theme, opts: VariantStyleOptions, decorations: object) {
  const radius = borderRadiusOf(theme, opts.borderRadius);
  return {
    ...PLAIN_PAPER,
    borderRadius: `${radius} ${radius} 0 0`,
    margin: 0,
    ...EDGE_WIDTH,
    maxHeight: `calc(100% - ${theme.spacing(DIALOG_SHEET.topGapUnits)})`,
    paddingBottom: SAFE_AREA_BOTTOM,
    ...decorations,
    ...edgeOf(theme),
  };
}

/** The sheet's grip: a short bar in the divider colour, centred above the header. */
export function sheetGripSx(theme: Theme) {
  const { grip } = DIALOG_SHEET;
  return {
    width: theme.spacing(grip.widthUnits),
    height: theme.spacing(grip.heightUnits),
    borderRadius: theme.spacing(grip.radiusUnits),
    bgcolor: 'divider',
    mx: 'auto',
    mt: theme.spacing(grip.topUnits),
    mb: theme.spacing(grip.bottomUnits),
    flex: 'none',
  };
}

export function variantStylesOf(theme: Theme, opts: VariantStyleOptions): SxProps<Theme> {
  const decorations = {
    ...glowStylesOf(theme, opts.glow),
    ...pulseStylesOf(theme, opts.pulse),
  };
  switch (opts.variant) {
    case 'glass':
      return {
        ...baseStylesOf(theme, opts),
        ...decorations,
        ...edgeOf(theme),
        backgroundColor: alpha(theme.palette.background.paper, DIALOG_GLASS.backgroundAlpha),
        backdropFilter: `blur(${rem(theme, DIALOG_GLASS.blurPx)})`,
        border: `${DIALOG_BORDER_WIDTH}px solid ${alpha(theme.palette.primary.main, DIALOG_GLASS.borderAlpha)}`,
        boxShadow: `${rems(theme, 0, DIALOG_GLASS.shadow.offsetY, DIALOG_GLASS.shadow.blurRadius)} ${shadowInk(theme, DIALOG_GLASS.shadow.alpha)}`,
      };
    case 'fullscreen':
      return {
        ...PLAIN_PAPER,
        borderRadius: 0,
        margin: 0,
        width: '100vw',
        // `100dvh`, not `100vh` — see `dynamicViewportHeight`.
        ...dynamicViewportHeight('height'),
        maxWidth: 'none',
        maxHeight: 'none',
        ...decorations,
        ...edgeOf(theme, { drawn: false }),
      };
    case 'drawer': {
      const radius = borderRadiusOf(theme, opts.borderRadius);
      return {
        ...PLAIN_PAPER,
        // `radius` is already a length (`theme.spacing(n)` → '16px', or 0): gluing
        // another `px` on wrote '16pxpx', which the browser dropped, leaving the
        // panel's leading corners square.
        borderRadius: `${radius} 0 0 ${radius}`,
        margin: 0,
        width: maxWidthOf(theme, opts.size),
        // Never wider than the screen: a 600px panel on a 375px phone put its
        // title and the start of every line off the left edge.
        maxWidth: '100%',
        ...dynamicViewportHeight('height'),
        maxHeight: 'none',
        ...decorations,
        ...edgeOf(theme),
      };
    }
    case 'sheet':
      return sheetStylesOf(theme, opts, decorations);
    default:
      return {
        ...baseStylesOf(theme, opts),
        // An auto cross-axis margin consumes the space above the paper while
        // preserving the themed bottom/side inset (from `sm` up) and the modal
        // focus path.
        ...(opts.variant === 'bottom-sheet' ? { marginTop: 'auto', ...phoneFlushStyles(theme) } : {}),
        ...decorations,
        ...defaultVariantStyles(theme, opts),
        ...edgeOf(theme, { gradient: opts.gradient }),
      };
  }
}

export function backdropSxOf(theme: Theme, glass: boolean) {
  return {
    backgroundColor: scrim(theme, glass ? DIALOG_BACKDROP.alpha.glass : DIALOG_BACKDROP.alpha.plain),
    backdropFilter: glass ? `blur(${rem(theme, DIALOG_BACKDROP.blurPx)})` : 'none',
  };
}
