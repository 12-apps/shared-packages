import * as React from 'react';
import type { ViewStyle } from 'react-native';

import type { BoxHalo } from './box-halo';
import { BOX_DONE_RING } from './Box.metrics';
import { PulseRing } from '../../../platform/pulse-ring.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { markHere } from '../../../tokens/words-on-fill';

/**
 * `doneRing` ON NATIVE: the platform's pulse ring, run once.
 *
 * The box mounts this only while the prop is `true`, so each `false` to `true`
 * plays it anew and only such a box asks the device about reduced motion. A
 * person who asked for less motion gets no ring; until the device answers,
 * none is drawn either, so it never flashes for them.
 */
export function DoneRing({ radius, testID }: { radius: number | string; testID: string }): React.JSX.Element | null {
  const theme = useUiTheme();
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <PulseRing
      once
      color={markHere(theme, theme.palette.success)}
      radius={radius}
      spread={BOX_DONE_RING.width}
      durationMs={BOX_DONE_RING.durationMs}
      fadeAt={BOX_DONE_RING.peakAt}
      opacity={BOX_DONE_RING.alpha}
      testID={testID}
    />
  );
}

type Rounded = { borderRadius?: unknown };

/** The radius the ring follows: the box's own corner, a number of dp or a percentage. */
const ringRadius = (corner: ViewStyle | null, resolved: Rounded): number | string => {
  const radius = corner?.borderRadius ?? resolved.borderRadius;
  return typeof radius === 'number' || typeof radius === 'string' ? radius : 0;
};

/** The rings a box can ask for; `halo` draws itself and wins. */
type Rings = { doneRing?: boolean; halo?: BoxHalo };

/**
 * The ring around the box: its `halo`, or its `doneRing`. A `doneRing` is
 * mounted only while on, so each `false` to `true` plays it once more.
 */
export const ringOf = ({ doneRing, halo }: Rings, corner: ViewStyle | null, resolved: Rounded, testID = 'box'): React.JSX.Element | null => {
  if (halo?.ring) return halo.ring({ style: { ...resolved, ...corner }, testID: `${testID}-halo` });
  return doneRing ? <DoneRing radius={ringRadius(corner, resolved)} testID={`${testID}-done-ring`} /> : null;
};
