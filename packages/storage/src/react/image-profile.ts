/**
 * What a shrunk photo is, with no way of shrinking in it: the profile and the
 * two sums every build shares. The browser shrinks on a canvas
 * (`./optimize-image`); a device shrinks with what its host gives
 * (`./optimize-image.native`). Both read this file, and neither the other.
 */

/** How an image is re-encoded. */
export interface ImageProfile {
  /**
   * Longest side, in pixels, of the uploaded image.
   *
   * Chosen against the largest box the photo is ever drawn into — a 4:3 hero on a
   * desktop viewport, with 2× headroom — NOT against the card. Storing only what
   * the card needs would make every zoom soft, and a zoom is exactly where
   * somebody looks closely.
   */
  maxEdge: number;
  /** WebP quality, 0–1. */
  quality: number;
}

export const CATALOG_IMAGE_PROFILE: ImageProfile = { maxEdge: 1280, quality: 0.82 };

/** Target box for `maxEdge`, preserving aspect ratio. Never enlarges. */
export function scaledSize(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { width, height };
  const ratio = maxEdge / longest;
  // At least 1px on the short side: a 4000×3 panorama would otherwise scale to a
  // zero-height canvas, and `drawImage` onto one throws.
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

/** `photo.png` → `photo.webp`; a name with no extension simply gains one. */
export function webpName(name: string): string {
  return `${name.replace(/\.[^.]+$/, '')}.webp`;
}
