/**
 * The numbers and names both Image renderers share. Plain TypeScript, no
 * MUI, no react-native.
 */
import type { ImageFit, ImageRadius } from './Image.base';

export const IMAGE_TEST_ID = 'image';
export const IMAGE_DEFAULT_FIT: ImageFit = 'cover';

/** Corner radii in px; `full` is a circle (a radius past any side). */
export const IMAGE_RADIUS: Readonly<Record<ImageRadius, number>> = Object.freeze({
  none: 0,
  sm: 4,
  md: 8,
  lg: 16,
  full: 9999,
});

/** `react-native` `resizeMode` for each fit: CSS `fill` is `stretch`, `none` is `center`. */
export const NATIVE_RESIZE_MODE: Readonly<Record<ImageFit, 'cover' | 'contain' | 'stretch' | 'center'>> = Object.freeze({
  cover: 'cover',
  contain: 'contain',
  fill: 'stretch',
  none: 'center',
});

/** An empty `alt` marks the picture decorative. */
export function isDecorative(alt: string): boolean {
  return alt.trim() === '';
}

/** A picture's width and height, in px. */
export interface PictureSize {
  width: number;
  height: number;
}

/**
 * The size a picture is drawn at under `maxWidth` and `maxHeight`: its own
 * size scaled DOWN until it fits both limits, its shape kept, and never scaled
 * up. It is what CSS `max-width` and `max-height` do to an `<img>`, computed
 * for a renderer that has no such rule.
 */
export function fitWithin(natural: PictureSize, maxWidth: number | undefined, maxHeight: number | undefined): PictureSize {
  const scale = Math.min(
    1,
    maxWidth === undefined ? 1 : maxWidth / natural.width,
    maxHeight === undefined ? 1 : maxHeight / natural.height,
  );
  return { width: natural.width * scale, height: natural.height * scale };
}
