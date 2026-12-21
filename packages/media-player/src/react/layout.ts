import type { CSSProperties } from 'react';

/**
 * Every length here is a percentage of the slot's OWN box, never of the
 * viewport and never a container query: the TV box this package exists for runs
 * Chrome 90, which has neither `cq*` units nor `aspect-ratio`, and a slot that
 * the host sizes (a grid cell, a hero, a full screen) is the only box that
 * matters.
 */

/**
 * The blurred copy is drawn small and scaled up. A blur costs by the pixels it
 * covers, so blurring a quarter-size layer (a sixteenth of the pixels) and
 * letting the scale-up soften it further is what a TV-box GPU can hold at 1080p
 * while a video decodes beside it.
 */
export const BLUR_DOWNSCALE = 4;
/** Slightly over 1, so the blur's own soft edge falls outside the slot. */
const BLUR_BLEED = 1.1;
const BLUR_RADIUS_PX = 6;
const BLUR_BRIGHTNESS = 0.5;

const FILL: CSSProperties = {
  position: 'absolute',
  left: 0,
  top: 0,
  width: '100%',
  height: '100%',
};

export const rootStyle: CSSProperties = {
  position: 'relative',
  width: '100%',
  height: '100%',
  overflow: 'hidden',
  backgroundColor: 'black',
};

export const blurBoxStyle: CSSProperties = {
  position: 'absolute',
  left: '50%',
  top: '50%',
  width: `${100 / BLUR_DOWNSCALE}%`,
  height: `${100 / BLUR_DOWNSCALE}%`,
  transform: `translate(-50%, -50%) scale(${BLUR_DOWNSCALE * BLUR_BLEED})`,
  pointerEvents: 'none',
};

export const blurImageStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  filter: `blur(${BLUR_RADIUS_PX}px) brightness(${BLUR_BRIGHTNESS})`,
};

/** The media itself, whole (`contain`) or filling (`cover`), centred either way. */
export function mediaStyle(fit: 'contain' | 'cover', hidden: boolean): CSSProperties {
  return {
    ...FILL,
    display: 'block',
    objectFit: fit,
    objectPosition: 'center',
    visibility: hidden ? 'hidden' : 'visible',
  };
}
