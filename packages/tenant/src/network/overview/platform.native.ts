/** The device's side of `platform.ts`: same names. */

/** A device has no page focus to lose, so nothing is sent to a text. */
export const FOCUS_TARGET: { tabIndex?: -1 } = {};

/** A device's font size scales a text and leaves a px box as it was. */
export const TEXT_OUTGROWS_PX: boolean = true;
