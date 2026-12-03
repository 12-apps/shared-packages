/**
 * The prototype's segmented control, drawn on MUI's ToggleButtonGroup: the
 * chosen part SOLID in the primary colour, the others plain, words as typed.
 * Shared by the window selector and the detail's two tabs.
 */
export const SEGMENT_SX = {
  textTransform: 'none',
  whiteSpace: 'nowrap',
  fontSize: '0.875rem',
  color: 'text.primary',
  '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'primary.main', color: 'primary.contrastText' },
} as const;
