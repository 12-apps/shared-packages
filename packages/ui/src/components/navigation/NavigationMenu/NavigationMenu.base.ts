import type { ReactNode } from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

/** What both renderers of `NavigationMenu` take. No MUI and no react-native here: it ships in both type outputs. */

export interface NavigationMenuItemBase {
  /**
   * Unique identifier for the menu item
   */
  id: string;

  /**
   * Label to display for the menu item
   */
  label: string;

  /**
   * Icon to display before the label
   */
  icon?: ReactNode;

  /**
   * URL to navigate to
   */
  href?: string;

  /**
   * Whether the item is currently active/selected
   */
  active?: boolean;

  /**
   * Whether the item is disabled
   */
  disabled?: boolean;

  /**
   * Badge/notification count
   */
  badge?: number | string;

  /**
   * Description text for the item
   */
  description?: string;
}

export interface NavigationMenuBaseProps {
  /**
   * The variant of the navigation menu
   */
  variant?: 'horizontal' | 'vertical' | 'mega';

  /**
   * Color scheme of the menu
   */
  /**
   * `neutral` is what this called `default`: the unaccented state, renamed to
   * the house word rather than kept as a third spelling of the same idea.
   */
  color?: Extract<ColorValue, 'primary' | 'secondary' | 'neutral'>;

  /**
   * Size of the menu items
   */
  size?: SizeValue;

  /**
   * Minimal style with no borders, shadows, or container backgrounds
   */
  minimal?: boolean;

  /**
   * Whether the menu is collapsible (vertical only)
   */
  collapsible?: boolean;

  /**
   * Whether the menu is currently collapsed
   */
  collapsed?: boolean;

  /**
   * Callback when collapse state changes
   */
  onCollapseChange?: (collapsed: boolean) => void;

  /**
   * The collapse control's text (vertical, `collapsible` only).
   * @default "Collapse" — a host passes `UI_LABELS[locale].navigationMenu.collapse`.
   */
  collapseLabel?: string;

  /**
   * The collapse control's accessible name while the menu is collapsed, when it
   * shows only its icon (vertical, `collapsible` only).
   * @default "Expand" — a host passes `UI_LABELS[locale].navigationMenu.expand`.
   */
  expandLabel?: string;

  /**
   * Custom logo/brand element
   */
  logo?: ReactNode;

  /**
   * Additional content to render at the end
   */
  endContent?: ReactNode;

  /**
   * Whether to show dividers between sections
   */
  showDividers?: boolean;
}
