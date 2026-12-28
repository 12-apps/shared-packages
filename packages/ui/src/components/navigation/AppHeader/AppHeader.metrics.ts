/** The header's numbers, in design px, read by both renderers. No MUI and no react-native here. */
import type { SizeValue } from '../../../tokens/vocabulary';

/** Bar height, before the optional `below` row. */
export const BAR_MIN_HEIGHT = { regular: 64, dense: 52 } as const;

/** The type size of the `meta` note, and its tracking in em. */
export const META_PX = 11;
export const META_TRACKING_EM = 0.08;

/** The mark's edge, per house size step. */
export const MARK_PX: Record<SizeValue, number> = { xs: 24, sm: 32, md: 40, lg: 48, xl: 56 };

/** Initials are set at 40% of the mark so a two-letter pair never touches the edge. */
export const INITIALS_RATIO = 0.4;

/** The initials' tracking, in em. */
export const INITIALS_TRACKING_EM = 0.02;

/** Title type scale, per house size step. */
export const TITLE_PX: Record<SizeValue, number> = { xs: 14, sm: 15, md: 17, lg: 20, xl: 24 };

/** The chevron beside a title that opens something. */
export const CHEVRON_PX = 20;
export const CHEVRON_OPACITY = 0.7;

/** The state line's dot. */
export const DOT_PX = 8;

/** The title's line, as a share of its size, and the placeholder line's. */
export const TITLE_LINE_HEIGHT = 1.2;
export const SKELETON_TITLE_RATIO = 1.4;

/** The placeholder's mark and its two lines. */
export const SKELETON_PX = { mark: 40, title: 140, line: 180, lineHeight: 16 } as const;

/** How wide the details dialog may grow. */
export const DETAILS_MAX_WIDTH = 460;

/**
 * The content cap as a share of the bar, or `null` for a cap in design px. A
 * number at or under 1 is a share, as MUI's `sx` reads it; 0 is a length.
 */
export function capShare(value: number): `${number}%` | null {
  return value <= 1 && value !== 0 ? `${value * 100}%` : null;
}

/** Where the smallest phones stop: under it the details sheet may fill the window. */
export const SMALLEST_PHONES_PX = 360;
