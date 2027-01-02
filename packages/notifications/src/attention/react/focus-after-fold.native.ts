/** On a PHONE nothing holds the keyboard's focus, so a tap moves none. `focus-after-fold.ts` is the browser's. */
export const focusAfterFold: (now: 'open' | 'folded') => void = () => undefined;
