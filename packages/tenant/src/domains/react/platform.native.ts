/** The device's side of `platform.ts`: same names. */

/** A device has no pointer to rest on a text, so there is no title. */
export const titled: (words: string) => { title?: string } = () => ({});
