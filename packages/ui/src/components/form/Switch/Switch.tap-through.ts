/**
 * For the drawn control, which lies over the area: the strip its own input
 * leaves free lets a press through, so no part of the area is dead. MUI's input
 * is three thumbs wide, and one of them is past the control, where it would be
 * pressed even while the control itself is hidden. Two of them stay: the thumb
 * and the track beside it. Only with the area behind it: until that arrives the
 * control is one with no `tapSize`.
 */
export const TAP_THROUGH = {
  pointerEvents: 'none',
  '& .MuiSwitch-switchBase:not(.Mui-disabled)': { pointerEvents: 'auto' },
  '& .MuiSwitch-switchBase .MuiSwitch-input': { left: 0, width: '200%' },
  '& .MuiSwitch-switchBase.Mui-checked .MuiSwitch-input': { left: '-100%' },
} as const;
