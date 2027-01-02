import type * as React from 'react';

import type { UiPaletteKey, UiTheme } from '../../../tokens/theme';

/** The corners a native halo may follow: the box's one radius, or one of its own a corner. */
export const HALO_CORNERS = ['borderRadius', 'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'] as const;

/** What a halo needs to know of the native box it surrounds. */
export interface BoxHaloFrame {
  /** The box's own style, for its corners and its border, one width or one a side. */
  style: Partial<Record<(typeof HALO_CORNERS)[number] | 'borderWidth' | 'borderTopWidth' | 'borderRightWidth' | 'borderBottomWidth' | 'borderLeftWidth', unknown>>;
  testID: string;
}

/**
 * A lasting halo around a box, made by a function of `@12-apps/ui/box-extras`
 * and handed to `halo`. The value carries its own drawing, so an app that
 * draws no halo ships none of it.
 */
export interface BoxHalo {
  readonly color: UiPaletteKey;
  /** The web's drawing, over the box's own `shadow`; `rem` is the theme's type scale. */
  sx?: (theme: UiTheme, rem: (px: number) => string, shadow: string | undefined) => Record<string, unknown>;
  /** The native drawing. */
  ring?: (frame: BoxHaloFrame) => React.JSX.Element;
}
