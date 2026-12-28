import type { NavigationMenuBaseProps, NavigationMenuItemBase } from './NavigationMenu.base';

export interface NavigationMenuItem extends NavigationMenuItemBase {
  /**
   * Click handler for the menu item
   */
  onClick?: (event: React.MouseEvent<HTMLElement>) => void;

  /**
   * Nested items for submenu
   */
  children?: NavigationMenuItem[];

  /**
   * Whether to show a chevron for submenu
   */
  showChevron?: boolean;

  /**
   * Target for the link
   */
  target?: '_blank' | '_self' | '_parent' | '_top';
}

export interface NavigationMenuProps extends NavigationMenuBaseProps {
  /**
   * Menu items to display
   */
  items: NavigationMenuItem[];

  /**
   * Maximum width for mega menu
   */
  maxWidth?: number | string;

  /**
   * Custom className
   */
  className?: string;

  /**
   * Custom styles
   */
  style?: React.CSSProperties;
}
