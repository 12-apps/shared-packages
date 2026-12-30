import type { StageFit } from './MediaStage.base';

export const STAGE_TEST_ID = 'media-stage';
export const STAGE_IMAGE_TEST_ID = 'stage-image';
export const STAGE_VIDEO_TEST_ID = 'stage-video';
export const STAGE_EMBED_TEST_ID = 'stage-embed';

/**
 * The backdrop is drawn small and scaled up. A blur costs by the pixels it
 * covers, so blurring a quarter-size layer (a sixteenth of the pixels) and
 * letting the scale-up soften it further is what a TV box's GPU can hold at
 * 1080p while a video decodes beside it.
 */
export const BACKDROP_DOWNSCALE = 4;
/** Slightly over 1, so the blur's own soft edge falls outside the stage. */
export const BACKDROP_BLEED = 1.1;
export const BACKDROP_BLUR = 6;
export const BACKDROP_BRIGHTNESS = 0.5;
/** The web's filter: its px are of the small layer, before the scale-up, so they follow no type scale. */
export const BACKDROP_FILTER = `blur(${BACKDROP_BLUR}px) brightness(${BACKDROP_BRIGHTNESS})`;

/** The shape the provider draws its video in: it letterboxes anything else inside the frame itself. */
const PLAYER_WIDTH = 16;
const PLAYER_HEIGHT = 9;

export interface StageSize {
  width: number;
  height: number;
}

/** A measured box: the one it had when nothing changed, so a repeated measure draws nothing again. */
export function nextSize(old: StageSize | null, width: number, height: number): StageSize {
  return old !== null && old.width === width && old.height === height ? old : { width, height };
}

/**
 * The player's 16:9 frame for a measured box: `contain` fits whole inside it,
 * `cover` overflows it. A frame cannot be sized from percentages alone without
 * `aspect-ratio`, which the TV box's Chrome 90 lacks. `null` before the first
 * measure, or in a box of 0: the frame then fills the box.
 */
export function playerFrameSize(box: StageSize | null, fit: StageFit): StageSize | null {
  if (box === null || box.width <= 0 || box.height <= 0) return null;
  const across = box.width / PLAYER_WIDTH;
  const down = box.height / PLAYER_HEIGHT;
  const unit = fit === 'cover' ? Math.max(across, down) : Math.min(across, down);
  const round = fit === 'cover' ? Math.ceil : Math.floor;
  return { width: round(unit * PLAYER_WIDTH), height: round(unit * PLAYER_HEIGHT) };
}
