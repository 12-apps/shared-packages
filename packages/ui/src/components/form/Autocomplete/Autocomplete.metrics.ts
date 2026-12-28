/** The numbers both `Autocomplete` renderers draw with, in px unless said. The list's own are in `../field-list`. */

/** The ghost text: its inset, which is the field's own padding, and how faint it is. */
export const GHOST_TEXT = { left: 14, opacity: 0.6 } as const;

/** The spinner in the field. */
export const AUTOCOMPLETE_SPINNER = 20;

/** Between chips and under them, and between a row's icon and its label, in spacing units. */
export const AUTOCOMPLETE_GAP_UNITS = { chips: 0.5, underChips: 1, row: 1 } as const;

/** The weight of the runs the query matched. */
export const MATCH_WEIGHT = 700;
