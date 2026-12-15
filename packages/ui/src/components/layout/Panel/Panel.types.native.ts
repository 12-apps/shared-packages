import type { StyleProp, ViewStyle } from 'react-native';

import type { PanelBaseProps } from './Panel.base';

export type { PanelAction, PanelBaseProps, PanelSubmit } from './Panel.base';

/** The native `Panel`: the shared contract, plus the frame's own style. */
export type PanelProps = PanelBaseProps & { style?: StyleProp<ViewStyle> };
