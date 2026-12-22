import type { ReactNode } from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR: no MUI and no react-native here, so it
 * ships in both declaration outputs. `onChange`, `onFocus` and `onBlur` are not
 * here: their names are the same on both sides, their events are each
 * renderer's own. What native accepts and does not draw is in NATIVE-NOTES.md.
 */
export type TabsVariant = 'default' | 'pills' | 'underline' | 'enclosed';

export type TabsDensity = 'normal' | 'compact';

/** A tab's inline count — see `TabItem.count`. */
export interface TabCount {
  value: string | number;
  /** `warning` asks for attention, `danger` for action; neutral otherwise. */
  tone?: 'neutral' | 'warning' | 'danger';
}

export interface TabItem {
  /**
   * Unique identifier for the tab
   */
  id: string;

  /**
   * Tab label
   */
  label: string;

  /**
   * Tab content
   */
  content: ReactNode;

  /**
   * Icon to display in the tab
   */
  icon?: ReactNode;

  /**
   * Whether the tab is disabled
   */
  disabled?: boolean;

  /**
   * Badge content to show on the tab
   */
  badge?: string | number;

  /**
   * A count said INSIDE the tab, after its label, as a small pill: how many
   * lines, events or charges the pane holds. `tone` marks one that asks for
   * action. Unlike `badge` it never floats over the label.
   */
  count?: TabCount;

  /**
   * Custom className for the tab
   */
  className?: string;

  /**
   * Whether the tab is closable
   */
  closable?: boolean;

  /**
   * Callback when tab is closed
   */
  onClose?: () => void;
}

export interface TabsBaseProps {
  /** A closable tab's dismiss — a glyph with no visible label. REQUIRED. */
  closeTabLabel: string;

  /**
   * The visual variant of the tabs
   */
  variant?: TabsVariant;

  /**
   * Size of the tabs
   */
  size?: SizeValue;

  /**
   * How much room the strip takes. `compact` is a 30px tab with 2px above and
   * below its label, whatever the `size`, and no panels box (nor its 16px band)
   * when no tab has any `content`: the strip a bar or a header carries.
   * Unset, `normal`: the size's own height.
   */
  density?: TabsDensity;

  /**
   * Array of tab items
   */
  items: TabItem[];

  /**
   * Currently active tab ID, or `false` for NO tab selected: a menu's strip
   * whose page belongs to none of its categories.
   */
  value: string | false;

  /**
   * Color theme for the tabs
   */
  color?: Extract<ColorValue, 'primary' | 'secondary'>;

  /**
   * Whether tabs should fill the full width
   */
  fullWidth?: boolean;

  /**
   * Position of the tabs
   */
  orientation?: 'horizontal' | 'vertical';

  /**
   * Whether to show dividers between tabs
   */
  showDividers?: boolean;

  /**
   * Whether tabs are centered
   */
  centered?: boolean;

  /**
   * Whether to allow scrolling tabs
   */
  scrollable?: boolean;

  /**
   * The ‹ › scroll buttons of a `scrollable` strip (ignored when the strip does
   * not scroll, which never has any):
   *
   * - `'auto'` (default): shown while the row overflows; the disabled one at
   *   either end collapses to no width.
   * - `true`: always shown, even when every tab fits.
   * - `false`: never rendered. The strip still scrolls by swipe, wheel and
   *   keyboard; a host that wants arrows draws its own (e.g. overlaid).
   * - `'desktop'`, `'on'`, `'off'`: **deprecated**, each behaves exactly as
   *   `'auto'` (as they always have). Use `false` for none, `true` for always.
   */
  scrollButtons?: boolean | 'auto' | 'desktop' | 'on' | 'off';

  /**
   * Whether the scroll buttons are shown on narrow (phone) viewports too.
   * Defaults to the value of `scrollable`, so a scrollable strip shows them on
   * phones; pass `false` to keep MUI's own rule of hiding them below `sm`.
   */
  allowScrollButtonsMobile?: boolean;

  /**
   * Pin the tab list in place (CSS `position: sticky`) while the tab panels
   * scroll beneath it. Useful for long, scrollable pages.
   */
  sticky?: boolean;

  /**
   * Offset from the top of the viewport (in px) when `sticky` is enabled — set
   * this to the height of any fixed header so the tab list parks just below it.
   * Defaults to `0`.
   */
  stickyOffset?: number;

  /**
   * Whether to show content animations
   */
  animateContent?: boolean;

  /**
   * Animation duration for content transitions
   */
  animationDuration?: number;

  /**
   * Whether to persist inactive tab content (keep in DOM)
   */
  persistContent?: boolean;

  /**
   * Callback when a tab is closed (for closable tabs)
   */
  onTabClose?: (tabId: string) => void;

  /**
   * Whether the tabs are disabled
   */
  disabled?: boolean;

  /**
   * Custom tab indicator color
   */
  indicatorColor?: string;

  /**
   * Whether to show loading state for tab content
   */
  loading?: boolean;

  /**
   * Custom loading component
   */
  loadingComponent?: ReactNode;

  /**
   * Optional test ID for testing purposes
   */
  dataTestId?: string;
}
