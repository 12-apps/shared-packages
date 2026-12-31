/**
 * What only a browser has: the screen imports `./platform`, and Metro resolves
 * `platform.native.ts` beside it. Values only, never a drawing.
 */

/** The words a browser shows whole over a text it cut. */
export const titled = (words: string): { title?: string } => ({ title: words });

/** Whether there is a clipboard to write to: a page on an insecure address has none. */
export const canCopy = (): boolean => typeof navigator.clipboard?.writeText === 'function';
