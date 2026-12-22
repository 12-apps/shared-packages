import type { StyleProp, ViewStyle } from 'react-native';

import type { LightboxBaseProps } from './Lightbox.base';

export type { AutoplayConfig, LightboxItem, LightboxRef } from './Lightbox.base';

/** The native `Lightbox`: the shared contract, its `style` last on the full-screen ground; there is no `className`. */
export interface LightboxProps extends LightboxBaseProps {
  style?: StyleProp<ViewStyle>;
}
