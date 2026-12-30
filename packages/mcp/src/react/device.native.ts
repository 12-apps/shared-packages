/** The device's side of `device.ts`. */

/** An app has no page to load anew: only its host knows how to read the connections again. */
export const defaultRetest: (() => void) | undefined = undefined;

/** A device has no numbered list: the screen writes the numbers. */
export const LIST_WRITES_NUMBERS: boolean = false;
