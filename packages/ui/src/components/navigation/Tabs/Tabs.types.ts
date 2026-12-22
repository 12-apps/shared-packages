import type { TabsProps as MuiTabsProps } from '@mui/material/Tabs/index.js';
import type { ReactNode } from 'react';

import type { TabsBaseProps } from './Tabs.base';

export type { TabCount, TabItem, TabsBaseProps, TabsDensity, TabsVariant } from './Tabs.base';

/** The web `Tabs`: the shared contract, plus what MUI's `Tabs` accepts that the contract does not name. */
export interface TabsProps
  extends TabsBaseProps,
    Omit<MuiTabsProps, keyof TabsBaseProps | 'children' | 'onChange' | 'onFocus' | 'onBlur'> {
  /**
   * Callback when tab changes
   */
  onChange: (event: React.SyntheticEvent, tabId: string) => void;

  /**
   * Custom class name
   */
  className?: string;

  /**
   * Custom tab panel styling
   */
  tabPanelProps?: {
    className?: string;
    style?: React.CSSProperties;
  };

  /**
   * Focus handler for tabs
   */
  onFocus?: React.FocusEventHandler<HTMLDivElement>;

  /**
   * Blur handler for tabs
   */
  onBlur?: React.FocusEventHandler<HTMLDivElement>;
}

export interface TabPanelProps {
  /**
   * Content to display
   */
  children?: ReactNode;

  /**
   * Tab ID
   */
  id: string;

  /**
   * Current active tab ID
   */
  value: string | false;

  /**
   * Whether to animate content transitions
   */
  animate?: boolean;

  /**
   * Animation duration
   */
  animationDuration?: number;

  /**
   * Whether to persist content when inactive
   */
  persist?: boolean;

  /**
   * Loading state
   */
  loading?: boolean;

  /**
   * Custom loading component
   */
  loadingComponent?: ReactNode;

  /**
   * Custom class name
   */
  className?: string;
}
