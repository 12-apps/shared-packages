import * as React from 'react';

/**
 * Native `AppFrame.Main`'s END gutter in dp, the larger of its gutter and its
 * `endRoom`, for a `Box` with `bleed="end"` inside it. `null` outside a Main,
 * where such a box bleeds nothing.
 */
export const AppFrameEndGutter = React.createContext<number | null>(null);

/** `bleed="end"`: out through the `AppFrame.Main` end gutter around the box, and padded back; nothing outside a Main. */
export function useEndBleed(bleed: 'end' | undefined): { marginRight?: number; paddingRight?: number } {
  const gutter = React.useContext(AppFrameEndGutter);
  return bleed === 'end' && gutter !== null ? { marginRight: -gutter, paddingRight: gutter } : {};
}
