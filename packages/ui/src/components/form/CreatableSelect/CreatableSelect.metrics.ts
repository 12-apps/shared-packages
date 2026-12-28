/** The numbers both `CreatableSelect` renderers draw with, in px. */
export const CREATABLE_SELECT = {
  /** A row's left inset: one step for the first level, and one more per level under it. */
  rowStep: 16,
  /** The spinner beside the arrow while the caller says `loading`. */
  spinner: 18,
} as const;

/** MUI `Autocomplete`'s clear and arrow buttons, which only the native build has to draw itself. */
export const FIELD_BUTTONS = {
  size: 28,
  clearIcon: 20,
  /** The outlined field's 14 px of padding, less the 9 MUI leaves beside the arrow. */
  pullRight: -5,
} as const;
