/**
 * THE NUMBERS BOTH `SearchPalette` RENDERERS DRAW WITH, in design px unless
 * named otherwise. The web turns the px into rem; native uses them as they are.
 */

export const PALETTE_CARD = { maxWidth: 640, elevation: 8, radiusUnits: 2 } as const;
/** Spacing units: the input row, the chip row, a result row and the message line. */
export const INPUT_ROW = { gap: 1.25, px: 2, py: 1.5 } as const;
export const CHIP_ROW = { gap: 1, px: 2, pb: 1.5 } as const;
export const RESULT_ROW = { gap: 1.25, px: 2, py: 1 } as const;
export const MESSAGE_ROW = { px: 2, py: 1.5 } as const;

export const QUERY_FONT_SIZE = 16;
export const SPINNER_SIZE = 18;
/** The square a result's image, avatar or icon stands in. */
export const LEAD_SIZE = 32;
export const TRAILING_FONT_SIZE = 12;
export const MATCH_WEIGHT = 700;

/**
 * Native only: the least height a finger gets on a row, and the field's own
 * line, which on the web is `InputBase`'s 23px line inside its 4px and 5px.
 */
export { TAP_FLOOR_PX as ROW_TAP_FLOOR_PX } from '../../../platform/tap-reach';
export const FIELD_LINE = { height: 32, top: 4, bottom: 5 } as const;
