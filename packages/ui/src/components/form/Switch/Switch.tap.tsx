import { styled } from '@mui/material/styles/index.js';
import React from 'react';

import { TAP_AREA_ATTRIBUTE, nearestTapArea } from '../../../platform/tap-nearest';
import { tapRem } from '../../../tokens/relative';

/**
 * A box centred on the control, at least `tapSize` each way and never smaller
 * than the control. Absolute, so it takes no room in the row.
 */
const TapArea = styled('label', {
  shouldForwardProp: (prop) => prop !== 'tapSize',
})<{ tapSize: number }>(({ theme, tapSize }) => ({
  position: 'absolute',
  top: '50%',
  left: '50%',
  width: '100%',
  height: '100%',
  minWidth: tapRem(theme, tapSize),
  minHeight: tapRem(theme, tapSize),
  transform: 'translate(-50%, -50%)',
  WebkitTapHighlightColor: 'transparent',
}));

/**
 * For the drawn control, which lies over the area: the strip its own input
 * leaves free lets a press through, so no part of the area is dead.
 */
export const TAP_THROUGH = {
  pointerEvents: 'none',
  '& .MuiSwitch-switchBase:not(.Mui-disabled)': { pointerEvents: 'auto' },
} as const;

/**
 * `tapSize` on the web: an empty `<label for>` behind the control, so the
 * browser itself focuses and toggles the input, and does neither when it is
 * disabled. Hidden from assistive technology: it adds nothing to the name.
 */
export const SwitchTapArea: React.FC<{
  flags: { tapSize?: number; loading?: boolean };
  inputId: string;
  disabled?: boolean;
  dataTestId?: string;
}> = ({ flags, inputId, disabled, dataTestId }) => flags.tapSize === undefined ? null : (
  <TapArea
    {...{ [TAP_AREA_ATTRIBUTE]: '' }}
    aria-hidden
    htmlFor={inputId}
    tapSize={flags.tapSize}
    style={flags.loading || disabled ? undefined : { cursor: 'pointer' }}
    data-testid={`${dataTestId ?? 'switch'}-tap-area`}
    onClick={(event) => {
      // The label's own click stops here; the click it makes on the input is the one a row hears.
      event.stopPropagation();
      const nearest = nearestTapArea(event.currentTarget, event.clientX, event.clientY);
      if (nearest === event.currentTarget) return;
      event.preventDefault();
      nearest.control?.click();
    }}
  />
);
