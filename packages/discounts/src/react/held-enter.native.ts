/** A device's half (a browser's is `held-enter.ts`): a finger answers, and no key is held. */
export const useHeldEnter: (asking: boolean) => () => void = () => () => undefined;
