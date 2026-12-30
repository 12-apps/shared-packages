/**
 * What only a browser has: the frame imports `./platform`, and Metro resolves
 * `platform.native.ts` beside it. Values only, never a drawing.
 */

/** A text the focus is sent to from code, and that Tab never stops on. */
export const FOCUS_TARGET: { tabIndex?: -1 } = { tabIndex: -1 };

/**
 * Whether a text can outgrow a box sized in px. In a browser both follow the
 * page's font size; on a device the reader's font size scales the text alone.
 */
export const TEXT_OUTGROWS_PX: boolean = false;
