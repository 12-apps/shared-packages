import * as React from 'react';

/**
 * Native `AppFrame.Main`'s END gutter in dp, the larger of its gutter and its
 * `endRoom`, for a `Box` with `bleed="end"` inside it. `null` outside a Main,
 * where such a box bleeds nothing.
 */
export const AppFrameEndGutter = React.createContext<number | null>(null);

/**
 * `bleed="end"`: out through the `AppFrame.Main` end gutter around the box, and
 * padded back; nothing outside a Main. With `belowPr`, a `below` entry that
 * holds writes the padding, and wins over the bleed's, as on web.
 */
export function useEndBleed(bleed: 'end' | undefined, belowPr = false): { marginRight?: number; paddingRight?: number } {
  const gutter = React.useContext(AppFrameEndGutter);
  if (bleed !== 'end' || gutter === null) return {};
  return belowPr ? { marginRight: -gutter } : { marginRight: -gutter, paddingRight: gutter };
}
