/**
 * The device's side of `scroll-parent.ts`. The scroll belongs to the host's
 * own `ScrollView`, which this screen cannot see, so nothing is saved and
 * nothing is restored.
 */
export type ScrollTarget = null;

export const scrollParentOf: (node: unknown) => ScrollTarget = () => null;

export const readScroll: (target: ScrollTarget) => number = () => 0;

export const writeScroll: (target: ScrollTarget, top: number) => void = () => undefined;
