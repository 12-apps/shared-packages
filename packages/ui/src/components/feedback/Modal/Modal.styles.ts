import { alpha, keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { tintOf } from '../../../tokens/declared-role';
import { scrim, shadowInk } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';

import { isGlassModal } from './Modal.base';
import type { ModalBorderRadius as Radius, ModalSize as Size, ModalVariant as Variant } from './Modal.base';
import {
  MODAL_BACKDROP,
  MODAL_BORDER_WIDTH,
  MODAL_ELEVATION,
  MODAL_GLASS,
  MODAL_GLOW,
  MODAL_GRADIENT,
  MODAL_MAX_WIDTH_PERCENT,
  MODAL_PLACEMENT,
  MODAL_PULSE,
  MODAL_RADIUS_UNITS,
  MODAL_WIDTH_PX,
} from './Modal.metrics';

const pulseAnimation = (theme: Theme) => keyframes`
  0% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 1;
  }
  70% {
    box-shadow: 0 0 0 ${rem(theme, MODAL_PULSE.spread)} currentColor;
    opacity: 0;
  }
  100% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 0;
  }
`;

/** `none` stays a bare 0: `theme.spacing(0)` would be the string `'0px'`. */
const radiusOf = (theme: Theme, radius: Radius): number | string => {
  const units = MODAL_RADIUS_UNITS[radius] ?? MODAL_RADIUS_UNITS.lg;
  return units === 0 ? 0 : theme.spacing(units);
};

const EDGE_MAX_HEIGHT = `${MODAL_PLACEMENT.edgeMaxHeightPercent}vh`;
const EDGE_OFFSET = `${MODAL_PLACEMENT.edgeOffsetPercent}%`;

/**
 * Where the panel sits. Top and bottom are the same layout anchored to opposite
 * edges; centre is the only one that offsets on both axes.
 *
 * Top and bottom are centred by auto side margins, never a transform: they
 * slide in, and MUI's `Slide` writes its own `transform` on the panel, which
 * replaced a `translateX(-50%)` and left the panel starting at the centre line,
 * running off the right edge.
 */
const EDGE_CENTRED: CSSObject = { left: 0, right: 0, marginLeft: 'auto', marginRight: 'auto' };

const PLACEMENTS: Record<string, CSSObject> = {
  top: { top: EDGE_OFFSET, ...EDGE_CENTRED, maxHeight: EDGE_MAX_HEIGHT },
  bottom: { bottom: EDGE_OFFSET, ...EDGE_CENTRED, maxHeight: EDGE_MAX_HEIGHT },
  center: {
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    maxHeight: `${MODAL_PLACEMENT.centerMaxHeightPercent}vh`,
  },
};

interface ModalStyleFlags {
  variant: Variant;
  size: Size;
  borderRadius: Radius;
  glass: boolean;
  gradient: boolean;
  glow: boolean;
  pulse: boolean;
}

/** The ring that expands out of the panel while `pulse` is set. */
const pulseRing = (theme: Theme): CSSObject => ({
  content: '""',
  position: 'absolute' as const,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  borderRadius: 'inherit',
  backgroundColor: theme.palette.primary.main,
  opacity: MODAL_PULSE.alpha,
  animation: `${pulseAnimation(theme)} ${MODAL_PULSE.durationMs / 1000}s infinite`,
  pointerEvents: 'none' as const,
  zIndex: -1,
});

/** The surface: its fill, its blur and the shadow that lifts it off the backdrop. */
const surface = (theme: Theme, flags: ModalStyleFlags): CSSObject => {
  const { variant, glass, gradient, glow } = flags;
  const isGlass = isGlassModal(variant, glass);

  const boxShadow = glow
    ? `${rems(theme, 0, 0, MODAL_GLOW.blurRadius)} ${alpha(theme.palette.primary.main, MODAL_GLOW.alpha)}`
    : isGlass
      ? `${rems(theme, 0, MODAL_GLASS.shadow.offsetY, MODAL_GLASS.shadow.blurRadius)} ${shadowInk(theme, MODAL_GLASS.shadow.alpha)}`
      : theme.shadows[MODAL_ELEVATION];

  return {
    backgroundColor: isGlass
      ? alpha(theme.palette.background.paper, MODAL_GLASS.backgroundAlpha)
      : theme.palette.background.paper,
    backdropFilter: isGlass
      ? `blur(${rem(theme, MODAL_GLASS.blurPx)})`
      : gradient
        ? `blur(${rem(theme, MODAL_GRADIENT.blurPx)})`
        : 'none',
    border: isGlass ? `${MODAL_BORDER_WIDTH}px solid ${alpha(theme.palette.primary.main, MODAL_GLASS.borderAlpha)}` : 'none',
    boxShadow,
    ...(gradient && {
      background: `linear-gradient(${MODAL_GRADIENT.angleDeg}deg, ${alpha(tintOf(theme.palette.primary), MODAL_GRADIENT.stopAlpha)}, ${alpha(tintOf(theme.palette.secondary), MODAL_GRADIENT.stopAlpha)})`,
    }),
  };
};

export const panelSx = (theme: Theme, flags: ModalStyleFlags): CSSObject => {
  const { variant, size, borderRadius, pulse } = flags;

  return {
    // A pulsing panel positions its own ring, so it becomes the containing block.
    position: pulse ? ('relative' as const) : ('absolute' as const),
    width: rem(theme, MODAL_WIDTH_PX[size] ?? MODAL_WIDTH_PX.md),
    maxWidth: `${MODAL_MAX_WIDTH_PERCENT}vw`,
    borderRadius: radiusOf(theme, borderRadius),
    outline: 0,
    overflowY: 'auto',
    transition: theme.transitions.create(
      ['box-shadow', 'background-color', 'backdrop-filter', 'transform'],
      { duration: theme.transitions.duration.standard },
    ),
    ...(PLACEMENTS[variant] ?? PLACEMENTS.center),
    ...surface(theme, flags),
    ...(pulse && { '&::after': pulseRing(theme) }),
  };
};

export const backdropSx = (theme: Theme, isGlass: boolean): CSSObject => ({
  backgroundColor: scrim(theme, isGlass ? MODAL_BACKDROP.alpha.glass : MODAL_BACKDROP.alpha.plain),
  backdropFilter: isGlass ? `blur(${rem(theme, MODAL_BACKDROP.glassBlurPx)})` : 'none',
});
