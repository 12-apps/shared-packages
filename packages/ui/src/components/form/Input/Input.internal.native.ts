import * as React from 'react';
import { Platform } from 'react-native';

/**
 * What a composition of this package (the map's search) changes on the native
 * `Input` it draws. NOT public: no index exports it, and a host has no use for
 * it. The web reaches the same through the `<input>`'s own props.
 */
export interface InputInternals {
  /**
   * A field that goes off for a moment, while its answer is on the way, keeps
   * the focus and only looks disabled. The composition ignores what is typed.
   */
  keepsFocus?: boolean;
}

export const InputInternalsContext = React.createContext<InputInternals>({});

/**
 * Whether the field is off for the host, whether it is off and keeps its focus,
 * and whether it takes text. In a browser `editable={false}` is `readOnly`,
 * which keeps the focus; on a device it can close the keyboard, so there the
 * field stays editable.
 */
export const fieldOff = (
  inactive: boolean,
  { keepsFocus = false }: InputInternals,
): { off: boolean; kept: boolean; editable: boolean } => ({
  off: inactive && !keepsFocus,
  kept: inactive && keepsFocus,
  editable: !inactive || (keepsFocus && Platform.OS !== 'web'),
});
