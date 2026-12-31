import * as React from 'react';
import { AccessibilityInfo } from 'react-native';

import type { NativeBoxLayout } from './box-layout';
import { BOX_LIFT } from './Box.metrics';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';

/**
 * `hover.lift` on native, while the pointer is over the box: the shadow at
 * once, and the rise as soon as the device says it does not reduce motion. It is
 * asked when the pointer comes, so a box nobody points at asks nothing.
 */
export function useLift(lifted: boolean, scale: number | undefined): Pick<NativeBoxLayout, 'boxShadow' | 'transform'> | null {
  const [rises, setRises] = React.useState(false);
  React.useEffect(() => {
    if (!lifted) return undefined;
    let over = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (reduced) => {
        if (over) setRises(!reduced);
      },
      () => undefined,
    );
    return () => {
      over = false;
      setRises(false);
    };
  }, [lifted]);
  if (!lifted) return null;
  const rise = { translateY: -BOX_LIFT.rise };
  return {
    boxShadow: ELEVATION_SHADOWS[BOX_LIFT.elevation],
    ...(rises ? { transform: scale === undefined ? [rise] : [rise, { scale }] } : {}),
  };
}
