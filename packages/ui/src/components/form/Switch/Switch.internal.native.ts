import * as React from 'react';
import type { ViewStyle } from 'react-native';

/**
 * What a composition of this package (a setting) changes on the native `Switch`
 * it draws. NOT public: no index exports it, and a host has no use for it. The
 * web reaches the same two through MUI's class names (`settingSwitchStyles`).
 */
export interface SwitchInternals {
  /** The track's colour while off, in place of `action.disabled`. */
  restingTrack?: string;
  /** Laid over the control, which is as big as the track: a focus ring. */
  controlStyle?: ViewStyle;
}

export const SwitchInternalsContext = React.createContext<SwitchInternals>({});
