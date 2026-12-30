import type { StageFit, StageShape } from './MediaStage.base';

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

/** The shape of a video that has told none: what most are, and the provider letterboxes the others inside the frame itself. */
const PLAYER_SHAPE: StageShape = { width: 16, height: 9 };

export interface StageSize {
  width: number;
  height: number;
}

/** A measured box: the one it had when nothing changed, so a repeated measure draws nothing again. */
export function nextSize(old: StageSize | null, width: number, height: number): StageSize {
  return old !== null && old.width === width && old.height === height ? old : { width, height };
}

const isLength = (value: number): boolean => Number.isFinite(value) && value > 0;

/** No video is longer one way than this many times the other: past it the size is no video's, and its frame would be a line. */
const MAX_RATIO = 10;

/** A width and a height as a shape, or `null` when they are none: an engine that does not know a picture's size says 0. */
export function shapeOf(width: number, height: number): StageShape | null {
  return isLength(width) && isLength(height) ? { width, height } : null;
}

/**
 * The player's frame for a measured box, in the video's own shape (16:9 without a
 * real one): `contain` fits whole inside the box, `cover` overflows it. A frame cannot be sized from percentages alone without
 * `aspect-ratio`, which the TV box's Chrome 90 lacks. `null` before the first
 * measure, or in a box of 0: the frame then fills the box.
 */
export function playerFrameSize(box: StageSize | null, fit: StageFit, shape?: StageShape): StageSize | null {
  if (box === null || box.width <= 0 || box.height <= 0) return null;
  const told = shape ? shapeOf(shape.width, shape.height) : null;
  const own = told !== null && Math.max(told.width, told.height) <= MAX_RATIO * Math.min(told.width, told.height) ? told : PLAYER_SHAPE;
  const across = box.width / own.width;
  const down = box.height / own.height;
  const unit = fit === 'cover' ? Math.max(across, down) : Math.min(across, down);
  const round = fit === 'cover' ? Math.ceil : Math.floor;
  return { width: round(unit * own.width), height: round(unit * own.height) };
}
