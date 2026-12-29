/**
 * Every number the web styles and the native build both draw `Toggle` with.
 */
import type { SizeValue } from '../../../tokens/vocabulary';

/**
 * Each size's padding (vertical, horizontal) and type, in design px, read
 * through the type scale. The vertical padding is not drawn: the height is the
 * theme's field height for the size.
 */
export const TOGGLE_SIZES: Record<SizeValue, { paddingPx: readonly [number, number]; fontPx: number }> = {
  xs: { paddingPx: [4, 8], fontPx: 12 },
  sm: { paddingPx: [6, 12], fontPx: 14 },
  md: { paddingPx: [8, 16], fontPx: 16 },
  lg: { paddingPx: [10, 20], fontPx: 18 },
  xl: { paddingPx: [12, 24], fontPx: 20 },
};

export const TOGGLE_FONT_WEIGHT = 500;

/** The space between the icon and the label, design px. */
export const TOGGLE_ICON_GAP_PX = 8;

/** The `outline` variant's border, design px. */
export const TOGGLE_OUTLINE_BORDER_PX = 2;

/** The `soft` variant's wash of the colour, at rest and selected. */
export const TOGGLE_SOFT_WASH = { rest: 0.1, selected: 0.2 } as const;

/** The shadow under the `default` variant's selected fill. */
export const TOGGLE_SELECTED_SHADOW = { y: 2, blur: 8, alpha: 0.3 } as const;

/** The least a finger is given, on both axes. */
export const TOGGLE_TOUCH_PX = 44;

/** Whether a chosen toggle paints a fill of its own (`soft` washes what lies around): the inks on it stay as typed. */
export const isChosenFill = (selected: boolean | undefined, variant: string | undefined): boolean => Boolean(selected) && variant !== 'soft';
