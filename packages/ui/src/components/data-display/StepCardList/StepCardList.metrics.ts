/**
 * The web `StepCardList`'s numbers, in px, as the native renderer reads them
 * (the web sets the same ones in its `sx`, in theme units of 8px).
 */

/** The marker circle (`sxRem(26)`). */
export const MARKER_SIZE = 26;

/** The marker's outline on every state but `done` (`sxRem(2)`). */
export const MARKER_BORDER_WIDTH = 2;

/** The done marker's check glyph (`sxRem(16)`). */
export const MARKER_GLYPH_SIZE = 16;

/** The card's corner (`borderRadius: 3`, three of the theme's 4px). */
export const STEP_CARD_RADIUS = 12;

/** Gap between the cards (`gap: 1.25`). */
export const LIST_GAP = 10;

/** Gap between a marker and its words (`gap: 1.5`). */
export const ROW_GAP = 12;

/** A closed card's padding across (`px: 1.75`) and down (`py: 1.5`). */
export const CLOSED_PADDING_X = 14;
export const CLOSED_PADDING_Y = 12;

/** The open card's padding (`p: 1.75`), and the gap from its heading to its face (`gap: 1.75`). */
export const OPEN_PADDING = 14;
export const OPEN_GAP = 14;

/** The keyboard's ring on a done card's button: 2px of primary, inset by its own width (`outlineOffset: -2`). */
export const FOCUS_RING_WIDTH = 2;

/** The "change" word's padding (`p: 1`), narrowed across in a list under `sm` (`px: 0.5`). */
export const CHANGE_WORD_PADDING = 8;
export const CHANGE_WORD_PADDING_NARROW_X = 4;

/** The "change" word's weight. */
export const CHANGE_WORD_WEIGHT = '600';

/** The default test id of the list; each item is `<id>-<step id>`. */
export const STEP_CARD_LIST_TEST_ID = 'step-card-list';

/** The web's container query is `max-width: sm`, so a list exactly `sm` wide is narrow too. */
export const changeWordIsNarrow = (listWidth: number | null, sm: number): boolean =>
  listWidth !== null && listWidth <= sm;
