/**
 * The carousel's numbers, in design px: the web draws them through the type
 * scale and React Native as dp, so the two cannot drift apart.
 */
import type {
  CarouselArrowsBaseProps,
  CarouselBaseProps,
  CarouselIndicatorsBaseProps,
} from './Carousel.base';

export const CAROUSEL_DEFAULTS = {
  variant: 'default',
  size: 'md',
  color: 'primary',
  autoPlay: false,
  autoPlayInterval: 3000,
  loop: true,
  showIndicators: true,
  showArrows: true,
  showThumbnails: false,
  glow: false,
  pulse: false,
  glass: false,
  gradient: false,
  loading: false,
  disabled: false,
  width: '100%',
  pauseOnHover: true,
  indicatorPosition: 'bottom',
  arrowPosition: 'overlay',
  animation: 'slide',
} satisfies Partial<CarouselBaseProps>;

export const INDICATORS_DEFAULTS = {
  position: 'bottom',
  color: 'primary',
  variant: 'dots',
} satisfies Partial<CarouselIndicatorsBaseProps>;

export const ARROWS_DEFAULTS = {
  position: 'overlay',
  disabled: false,
  disablePrev: false,
  disableNext: false,
  color: 'primary',
  size: 'md',
} satisfies Partial<CarouselArrowsBaseProps>;

/** The frame's height with no `height` given. */
export const DEFAULT_FRAME_HEIGHT = 400;

/** The frame's height per `size`, used when `height` is a string. */
export const FRAME_HEIGHTS = { xs: 200, sm: 300, md: 400, lg: 500, xl: 600 } as const;

/** One page turn, in ms; none under reduced motion. */
export const TRANSITION_MS = 600;

/** How far a drag moves before it is one, and how far it must go to page. */
export const SWIPE = { slop: 8, distance: 50 } as const;

/** The `lines` indicator. */
export const LINE = { width: 20, activeWidth: 30, height: 3, idleAlpha: 0.3 } as const;

/** The `numbers` indicator. */
export const NUMBER = { side: 24, fontSize: 12 } as const;

/** The `dots` indicator. */
export const DOT = { idleAlpha: 0.3, activeScale: 1.2 } as const;

/** The `pills` indicator: the mark, and the square target it sits in. */
export const PILL = { target: 24, width: 8, activeWidth: 20, height: 8, radius: 4, idleAlpha: 0.55 } as const;

/** Pills over the photo: the idle one's alpha, and the scrim chip's. */
export const PILL_ON_PHOTO = { idleAlpha: 0.7, scrimAlpha: 0.5 } as const;

/** An arrow's distance from the frame's side. */
export const ARROW_OFFSET = { default: 8, surface: 16, outside: -40 } as const;

/** How the arrows sit over the photo. */
export const ARROW_ALPHA = { ground: 0.8, surfaceGround: 0.95, overlay: 0.7, disabled: 0.3 } as const;

/** The counter chip's scrim. */
export const COUNTER_SCRIM_ALPHA = 0.6;

const THUMBNAIL_SIDES = { xs: 40, sm: 60, md: 80, lg: 100, xl: 120 } as const;

/** A thumbnail's side: 60 for a size the table does not know. */
export const thumbnailSide = (size: string): number =>
  THUMBNAIL_SIDES[size as keyof typeof THUMBNAIL_SIDES] ?? 60;

export const THUMBNAIL = { border: 2, idleOpacity: 0.6, gapBelowFrame: 16, groundAlpha: 0.9 } as const;
