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
} as const;

/** A small native select whose control is still a 40px touch target. */
export const SELECT_FIELD_SX = {
  '& select': { minHeight: 40, boxSizing: 'border-box' },
} as const;
