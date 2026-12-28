import type { CSSProperties } from 'react';

import type { MenubarBaseProps, MenubarGroupBaseProps, MenubarItem, MenubarSeparatorBaseProps } from './Menubar.base';
import type { ColorValue, SizeValue } from '../../../tokens/scales';

export type { MenubarItem } from './Menubar.base';

export interface MenubarProps extends MenubarBaseProps {
  ripple?: boolean;
  className?: string;
  style?: CSSProperties;
  sticky?: boolean;
  blur?: boolean;
}

export interface MenubarGroupProps extends MenubarGroupBaseProps {
  size?: SizeValue;
  color?: ColorValue;
  className?: string;
  style?: CSSProperties;
}

export interface MenubarItemProps extends MenubarItem {
  selected?: boolean;
  onClick?: () => void;
  size?: SizeValue;
  color?: ColorValue;
  showShortcut?: boolean;
  ripple?: boolean;
  className?: string;
  style?: CSSProperties;
}

export interface MenubarSeparatorProps extends MenubarSeparatorBaseProps {
  className?: string;
  style?: CSSProperties;
}
