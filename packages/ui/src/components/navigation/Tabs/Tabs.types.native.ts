import type { ReactNode } from 'react';
import type { GestureResponderEvent, StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { TabsBaseProps } from './Tabs.base';

export type { TabCount, TabItem, TabsBaseProps, TabsDensity, TabsVariant } from './Tabs.base';

/**
 * The native `Tabs`: the shared contract. `onChange` keeps the web's name and
 * shape, `(event, tabId)`, and like MUI's fires for a tab that is not the
 * selected one. `style` reaches the root, which holds the strip and the panels.
 */
export interface TabsProps extends TabsBaseProps {
  onChange: (event: GestureResponderEvent, tabId: string) => void;
  /** Focus entering or leaving the strip, as the web's `onFocus`/`onBlur` on the tab list. */
  onFocus?: ViewProps['onFocus'];
  onBlur?: ViewProps['onBlur'];
  style?: StyleProp<ViewStyle>;
  /** `style` reaches every panel. The web's `className` has no native twin. */
  tabPanelProps?: { style?: StyleProp<ViewStyle> };
  /** React Native's spelling of {@link TabsBaseProps.dataTestId}. */
  testID?: string;
}

/** One panel: the web's `TabPanelProps`, with `style` for its `className`. */
export interface TabPanelProps {
  children?: ReactNode;
  id: string;
  /** The selected tab's id, or `false` for none. */
  value: string | false;
  animate?: boolean;
  animationDuration?: number;
  /** Keeps the panel mounted, hidden, while its tab is not selected. */
  persist?: boolean;
  loading?: boolean;
  loadingComponent?: ReactNode;
  style?: StyleProp<ViewStyle>;
}
