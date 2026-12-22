import * as React from 'react';
import { SafeAreaInsetsContext, type EdgeInsets } from 'react-native-safe-area-context';

const NO_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * The device's safe-area insets, or zeros with no `SafeAreaProvider` above.
 * The library's own `useSafeAreaInsets` throws there; a layer that only pads
 * itself has nothing to pad then, and still draws.
 */
export function useOptionalSafeAreaInsets(): EdgeInsets {
  return React.useContext(SafeAreaInsetsContext) ?? NO_INSETS;
}
