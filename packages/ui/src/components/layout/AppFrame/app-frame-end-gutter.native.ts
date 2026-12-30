import * as React from 'react';

/**
 * Native `AppFrame.Main`'s END gutter in dp, the larger of its gutter and its
 * `endRoom`, for a `Box` with `bleed="end"` inside it. `null` outside a Main,
 * where such a box bleeds nothing.
 */
export const AppFrameEndGutter = React.createContext<number | null>(null);
