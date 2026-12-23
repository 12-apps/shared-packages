import type { GestureResponderEvent, ViewProps } from 'react-native';

import type { NavigationMenuBaseProps, NavigationMenuItemBase } from './NavigationMenu.base';

export type { NavigationMenuBaseProps, NavigationMenuItemBase } from './NavigationMenu.base';

/** The web's `showChevron` is absent: neither renderer reads it, a parent always shows its chevron. */
export interface NavigationMenuItem extends NavigationMenuItemBase {
  /** Runs before the move; `event.preventDefault()` keeps an `href` from being followed. */
  onClick?: (event: GestureResponderEvent) => void;
  /** Nested items, at any depth. An item with children opens them, and its own `href` is not followed. */
  children?: NavigationMenuItem[];
  /** In a browser, the anchor's target. A device has no tabs or frames, so both open the same way there. */
  target?: '_blank' | '_self';
}

/** The web's `className` is absent: `style` is the override (see NATIVE-NOTES.md). */
export interface NavigationMenuProps
  extends NavigationMenuBaseProps, Omit<ViewProps, keyof NavigationMenuBaseProps | 'children'> {
  items: NavigationMenuItem[];
  /** The `mega` menu's maximum width: design px, or a share of its parent. */
  maxWidth?: number | `${number}%`;
  dataTestId?: string;
}
