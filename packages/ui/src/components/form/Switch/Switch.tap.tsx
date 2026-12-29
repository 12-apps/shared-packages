import { styled } from '@mui/material/styles/index.js';
import React from 'react';

import { TAP_AREA_ATTRIBUTE, nearestTapArea } from '../../../platform/tap-nearest';
import { tapRem } from '../../../tokens/relative';

/** Exactly the control's own box, so its middle is the control's. Absolute: it takes no room in the row. */
const TapArea = styled('label')({
  position: 'absolute',
  inset: 0,
  WebkitTapHighlightColor: 'transparent',
});

/**
 * The part a finger meets: at least `tapSize` each way, centred on the control.
 * It is drawn by an `<svg>` that lets it spill, because a browser counts that as
 * paint: a plain box reaching past the end of a list would make the list scroll.
 */
const TapReach = styled('svg', {
  shouldForwardProp: (prop) => prop !== 'tapSize',
})<{ tapSize: number }>(({ theme, tapSize }) => {
  const reach = `max(100%, ${tapRem(theme, tapSize)})`;
  return {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    overflow: 'visible',
    pointerEvents: 'none',
    '& rect': {
      x: `calc(50% - ${reach} / 2)`,
      y: `calc(50% - ${reach} / 2)`,
      width: reach,
      height: reach,
      fill: 'none',
      pointerEvents: 'all',
    },
  };
});

/**
 * `tapSize` on the web: an empty `<label for>` behind the control, which passes
 * a press on to the input of the switch that answers. Hidden from assistive
 * technology: it adds nothing to the name.
 */
export const SwitchTapArea: React.FC<{
  tapSize: number;
  inputId: string;
  /** It cannot be pressed now: `disabled`, or `loading`. */
  inert: boolean;
  dataTestId?: string;
}> = ({ tapSize, inputId, inert, dataTestId }) => (
  <TapArea
    {...{ [TAP_AREA_ATTRIBUTE]: '' }}
    aria-hidden
    htmlFor={inputId}
    style={inert ? undefined : { cursor: 'pointer' }}
    data-testid={`${dataTestId ?? 'switch'}-tap-area`}
    onClick={(event) => {
      // The label's own default scrolls a partly hidden switch into view, and may be the wrong switch's.
      event.preventDefault();
      const control = nearestTapArea(event.currentTarget, event.clientX, event.clientY)?.control;
      // No switch answers: what is behind, a clickable row, hears this press.
      if (!control || control.matches(':disabled')) return;
      // The click made on the input is the one a row hears.
      event.stopPropagation();
      // A finger landed here, not a keyboard, so the switch takes focus with no focus ring.
      const quiet: FocusOptions & { focusVisible: boolean } = { preventScroll: true, focusVisible: false };
      control.focus(quiet);
      control.click();
    }}
  >
    <TapReach tapSize={tapSize} focusable="false">
      <rect />
    </TapReach>
  </TapArea>
);
