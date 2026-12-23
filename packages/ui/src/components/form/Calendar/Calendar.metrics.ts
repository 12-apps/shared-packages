/**
 * THE CALENDAR'S SIZES, IN DESIGN PX.
 *
 * Read by both renderers. The web multiplies them by the type scale (`sxRem`,
 * `rem`); the native half uses them as dp.
 */

/** Days in a week row, and the columns of the day grid. */
export const WEEK_COLUMNS = 7;

/** A month: up to seven full columns, wrapping under a 280 basis (`MONTH_SX`). */
export const MONTH_SIZE = { maxWidth: 304, basis: 280 } as const;

/** The caption's spacer and the weekday row's height. */
export const WEEKDAY_ROW_HEIGHT = 32;
export const WEEKDAY_FONT_SIZE = 14;

/** A day: its face, the space under its row, and its ring when it is today. */
export const DAY_SIZE = { cell: 40, rowGap: 4, todayRing: 1.5, outsideOpacity: 0.5 } as const;

/** The month arrows' and the pick grids' smallest edge: a touch target at any width. */
export const TOUCH_TARGET = 44;

/** The pick grids of `captionLayout="selectors"`. */
export const YEAR_COLUMNS = 4;
export const MONTH_COLUMNS = 3;
