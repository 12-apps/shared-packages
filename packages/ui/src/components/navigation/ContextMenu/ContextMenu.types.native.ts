import type { StyleProp, ViewStyle } from 'react-native';

import type { ContextMenuBaseProps } from './ContextMenu.base';

export type { ContextMenuBaseProps, ContextMenuItem } from './ContextMenu.base';

/** Where the menu was asked for, in the window: the finger, the mouse, or the trigger's corner for a screen reader. */
export interface ContextMenuOpenEvent {
  x: number;
  y: number;
}

export interface ContextMenuProps extends ContextMenuBaseProps {
  onOpen?: (event: ContextMenuOpenEvent) => void;
  /** What a screen reader calls the action that opens the menu, which has no word of its own on iOS. */
  openLabel?: string;
  triggerStyle?: StyleProp<ViewStyle>;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}
