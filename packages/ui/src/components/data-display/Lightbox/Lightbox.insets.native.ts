import * as React from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

export type EdgeInsets = Record<'top' | 'right' | 'bottom' | 'left', number>;

const NO_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/** The notch and the system bars the viewer draws under; none without a `SafeAreaProvider` above. */
export const useEdgeInsets = (): EdgeInsets => React.useContext(SafeAreaInsetsContext) ?? NO_INSETS;
