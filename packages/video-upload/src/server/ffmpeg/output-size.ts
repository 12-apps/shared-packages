/** A picture as a file stores it, before its rotation is applied. */
export interface SourcePicture {
  width: number;
  height: number;
  /** Sample aspect ratio: how wide a stored pixel is shown, `1` for a square one. */
  pixelAspect: number;
  /** Degrees the player must turn it by, in either direction. */
  rotation: number;
}

interface PictureSize {
  width: number;
  height: number;
}

/** The nearest even number, never above `ceiling`: yuv420p has no odd sizes. */
function even(target: number, ceiling: number): number {
  return Math.max(2, Math.min(2 * Math.round(target / 2), 2 * Math.floor(ceiling / 2)));
}

/**
 * The converted picture's size: as a person sees it (turned, with square pixels),
 * scaled down to fit a 16:9 box `maxHeight` high, never up. For `1080` the box is
 * 1920x1080, so a landscape 4K clip gives 1920x1080 and an upright one 608x1080.
 */
export function outputSize(source: SourcePicture, maxHeight: number): PictureSize {
  const shownWidth = source.width * source.pixelAspect;
  const onItsSide = Math.abs((Math.abs(source.rotation) % 180) - 90) <= 1;
  const width = onItsSide ? source.height : shownWidth;
  const height = onItsSide ? shownWidth : source.height;
  const maxWidth = Math.round((maxHeight * 16) / 9);
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  return {
    width: even(width * scale, Math.min(width, maxWidth)),
    height: even(height * scale, Math.min(height, maxHeight)),
  };
}
