/** The numbers both `Autocomplete` renderers draw with, in px unless said. */

/** The dropdown: its height before it scrolls, and the paper's elevation step. */
export const SUGGESTION_LIST = { maxHeight: 300, elevation: 8 } as const;

/** The ghost text: its inset, which is the field's own padding, and how faint it is. */
export const GHOST_TEXT = { left: 14, opacity: 0.6 } as const;

/** The spinner in the field and the one beside the loading text. */
export const AUTOCOMPLETE_SPINNER = { field: 20, row: 16 } as const;

/** Between chips and under them, and between a row's icon and its label, in spacing units. */
export const AUTOCOMPLETE_GAP_UNITS = { chips: 0.5, underChips: 1, row: 1 } as const;

/** The weight of the runs the query matched. */
export const MATCH_WEIGHT = 700;
