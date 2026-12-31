/** The device's side of `platform.ts`: same names. */

/** A device has no pointer to rest on a text, so there is no title. */
export const titled: (words: string) => { title?: string } = () => ({});

/** A device always has a clipboard; ui's `copyText` picks which one. */
export const canCopy = (): boolean => true;
