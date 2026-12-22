import type { ScrollViewProps, StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { SidebarBaseProps, SidebarPartBaseProps } from './Sidebar.base';

export type { SidebarBaseProps, SidebarPartBaseProps, SidebarVariant } from './Sidebar.base';

/** The web's `className` and `onToggle` are absent: neither does anything here (see NATIVE-NOTES.md). */
export type SidebarProps = SidebarBaseProps &
  Omit<ViewProps, keyof SidebarBaseProps | 'style'> & { style?: StyleProp<ViewStyle> };

type SidebarPartProps = SidebarPartBaseProps &
  Omit<ViewProps, keyof SidebarPartBaseProps | 'style'> & { style?: StyleProp<ViewStyle> };

export type SidebarHeaderProps = SidebarPartProps;

export type SidebarFooterProps = SidebarPartProps;

/** The scrolling part, so it takes a `ScrollView`'s props. */
export type SidebarContentProps = SidebarPartBaseProps & Omit<ScrollViewProps, keyof SidebarPartBaseProps>;
