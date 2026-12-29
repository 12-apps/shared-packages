import type * as React from 'react';

import type { UiPaletteKey, UiTheme } from '../../../tokens/theme';

/** What a halo needs to know of the native box it surrounds. */
export interface BoxHaloFrame {
  /** The box's own style, for its corner and its border, one width or one a side. */
  style: Partial<Record<'borderRadius' | 'borderWidth' | 'borderTopWidth' | 'borderRightWidth' | 'borderBottomWidth' | 'borderLeftWidth', unknown>>;
  testID: string;
}

/**
 * A lasting ring around a box, made by a function of `@12-apps/ui/box-extras`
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
