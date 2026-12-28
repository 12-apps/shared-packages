import type { StyleProp, ViewStyle } from 'react-native';

import type { CommandPaletteBaseProps } from './CommandPalette.base';

export type { PaletteCommand } from './CommandPalette.base';

export interface CommandPaletteProps extends CommandPaletteBaseProps {
  /** The paper's width: dp, or a share of the room between the margins. 640 at most, as on the web. */
  width?: number | `${number}%`;
  /** The whole paper's height: dp, or a share of the window. */
  maxHeight?: number | `${number}%`;
  /** Added to the paper's own style. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
  'data-testid'?: string;
}
