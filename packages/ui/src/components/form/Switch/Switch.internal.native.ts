import * as React from 'react';
import type { View, ViewStyle } from 'react-native';

/**
 * What a composition of this package (a setting) changes on the native `Switch`
 * it draws. NOT public: no index exports it, and a host has no use for it. The
 * web reaches the same through MUI's class names (`settingSwitchStyles`) and
 * the input's ref.
 */
export interface SwitchInternals {
  /** The track's colour while off, in place of `action.disabled`. */
  restingTrack?: string;
  /** Laid over the control, which is as big as the track: a focus ring. */
  controlStyle?: ViewStyle;
  /** The control itself; the `Switch`'s own ref is the box round it. */
  controlRef?: React.Ref<View>;
}

export const SwitchInternalsContext = React.createContext<SwitchInternals>({});

/** The track's own paint stands while the switch is on, and when no composition set a resting colour. */
export const restingTrackPaint = (restingTrack: string | undefined, checked: boolean): ViewStyle | null =>
  restingTrack === undefined || checked ? null : { backgroundColor: restingTrack };
