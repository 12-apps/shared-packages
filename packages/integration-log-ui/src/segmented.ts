/**
 * The prototype's segmented control, drawn on MUI's ToggleButtonGroup: the
 * chosen part SOLID in the primary colour, the others plain, words as typed.
 * Shared by the window selector and the detail's two tabs.
 */
export const SEGMENT_SX = {
  textTransform: 'none',
  whiteSpace: 'nowrap',
  // A 40px touch target on a phone (review checklist), MUI's small is 37.
  minHeight: 40,
  minWidth: 40,
  fontSize: '0.875rem',
  color: 'text.primary',
  '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'primary.main', color: 'primary.contrastText' },
  // Drawn OUTSIDE the part: on the solid chosen part a ring in its own colour would not show.
  '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '2px', zIndex: 1 },
} as const;

/** The same ring on a plain button, whose only keyboard cue was MUI's ripple. */
export const BUTTON_FOCUS_RING = {
  '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '2px' },
} as const;

/** A keyboard focus ring drawn inside the element, for rows in a clipped list. */
export const INSET_FOCUS_RING = {
  '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '-3px' },
} as const;

/** A small native select whose control is still a 40px touch target. */
export const SELECT_FIELD_SX = {
  '& select': { minHeight: 40, boxSizing: 'border-box' },
} as const;
