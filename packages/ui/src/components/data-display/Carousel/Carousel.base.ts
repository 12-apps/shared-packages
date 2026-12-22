import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import type { ReactNode } from 'react';
import type { CarouselCopy } from '../../../copy';

/** One slide, the same on both renderers. */
export interface CarouselItem {
  id: string;
  content: ReactNode;
  title?: string;
  description?: string;
  image?: string;
  alt?: string;
}

/**
 * The neutral contract: what the web and the native `Carousel` both take. Each
 * renderer adds only its own `style` (and the web its `className`).
 */
export interface CarouselBaseProps {
  /**
   * The arrows' accessible names (a glyph and nothing else, so this IS what a
   * screen reader announces), plus the optional region, slide and counter
   * wording. REQUIRED.
   */
  copy: CarouselCopy;
  items: CarouselItem[];
  variant?: 'default' | 'glass' | 'gradient' | 'elevated' | 'minimal' | 'cards';
  size?: SizeValue;
  color?: ColorValue;
  autoPlay?: boolean;
  autoPlayInterval?: number;
  loop?: boolean;
  showIndicators?: boolean;
  showArrows?: boolean;
  showThumbnails?: boolean;
  fade?: boolean;
  glow?: boolean;
  pulse?: boolean;
  glass?: boolean;
  gradient?: boolean;
  ripple?: boolean;
  loading?: boolean;
  disabled?: boolean;
  /**
   * Design px; 400 when unset, and a string falls back to the `size` preset.
   * For a proportion instead, pass `style={{ height: 'auto', aspectRatio: 4 / 3 }}`.
   */
  height?: number | string;
  width?: number | string;
  spacing?: number;
  slidesPerView?: number;
  centerMode?: boolean;
  pauseOnHover?: boolean;
  onClick?: (item: CarouselItem, index: number) => void;
  onChange?: (index: number) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** `below` draws the row after the frame, outside the photo; the rest sit on it. */
  indicatorPosition?: 'top' | 'bottom' | 'left' | 'right' | 'below';
  arrowPosition?: 'inside' | 'outside' | 'overlay';
  animation?: 'slide' | 'fade' | 'zoom' | 'flip';
  /** The slide shown first (0-based, clamped). Read once, on mount. */
  startIndex?: number;
  /**
   * Draws an "n of m" chip on the photo, worded by `copy.position`. Stays in
   * step with the indicators. Hidden with a single item.
   */
  showCounter?: boolean;
  counterPosition?: 'top-end' | 'bottom-end';
  /** How the indicators look; `pills` is small dots with a wider current one. */
  indicatorVariant?: NonNullable<CarouselIndicatorsBaseProps['variant']>;
  /** The arrows' look; `default` is as it always was. */
  arrowVariant?: 'default' | 'surface';
  /** Hides the arrows on a touch-only device, where a swipe does their job. */
  hideArrowsOnTouch?: boolean;
}

export interface CarouselIndicatorsBaseProps {
  count: number;
  activeIndex: number;
  onSelect: (index: number) => void;
  position?: 'top' | 'bottom' | 'left' | 'right' | 'below';
  color?: ColorValue;
  variant?: 'dots' | 'lines' | 'numbers' | 'pills';
  /** Names each indicator through `goToSlide`; the English pack's wording when omitted. */
  copy?: CarouselCopy;
}

export interface CarouselArrowsBaseProps {
  copy: CarouselCopy;
  onPrev: () => void;
  onNext: () => void;
  position?: 'inside' | 'outside' | 'overlay';
  disabled?: boolean;
  disablePrev?: boolean;
  disableNext?: boolean;
  /** Hidden on a touch-only device, where a swipe does their job. */
  hideOnTouch?: boolean;
  /** `surface` is the storefront look: a near-opaque surface circle, ink chevron, 16 px in. Default unchanged. */
  variant?: 'default' | 'surface';
  color?: ColorValue;
  size?: SizeValue;
}

export interface CarouselThumbnailsBaseProps {
  items: CarouselItem[];
  activeIndex: number;
  onSelect: (index: number) => void;
  size?: SizeValue;
}
