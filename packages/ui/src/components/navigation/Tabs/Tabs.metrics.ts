import type { TabsBaseProps, TabItem } from './Tabs.base';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';

/**
 * THE NUMBERS BOTH STRIPS ARE DRAWN WITH: no MUI and no react-native here. The
 * web feeds px through `rem()` and units through `theme.spacing()`; native
 * reads px as dp and units through its own theme's `spacing()`.
 */

/** A tab's box: its floor and type in px, its padding in spacing units. */
export interface TabSizeMetrics {
  minHeight: number;
  fontSize: number;
  py: number;
  px: number;
}

/** The sizes this package draws itself. The others keep {@link MUI_TAB}'s box. */
export const TAB_SIZES = {
  sm: { minHeight: 32, fontSize: 14, py: 0.5, px: 1.5 },
  lg: { minHeight: 56, fontSize: 18, py: 1.5, px: 3 },
} as const satisfies Record<string, TabSizeMetrics>;

/** MUI's own `Tab`, which the web inherits and native restates. */
export const MUI_TAB = {
  minHeight: 48,
  fontSize: 14,
  py: 1.5,
  px: 2,
  minWidth: 90,
  maxWidth: 360,
  fontWeight: 500,
  lineHeight: 1.25,
  letterSpacingEm: 0.02857,
} as const;

/** `density="compact"`: a tab's floor in px, its vertical padding in units. */
export const COMPACT_TAB = { minHeight: 30, py: 0.25 } as const;

/** The ring inside a focused tab on the web, in px. */
export const TAB_FOCUS_RING = 2;

/** The bar that says which tab is selected, in px. */
export const TAB_INDICATOR = {
  default: { height: 3, radius: 3 },
  underline: { height: 2, radius: 1 },
  /** MUI's own width for the bar of a vertical strip. */
  verticalWidth: 2,
} as const;

/** Per variant: `radius`, `mx`, `gap`, `py` and `px` in spacing units, the shadow in px. */
export const PILL_TAB = {
  radius: 3,
  mx: 0.5,
  hoverWash: 0.08,
  shadow: { y: 4, blur: 12, opacity: 0.3 },
} as const;
export const UNDERLINE_TAB = { gap: 2, py: 1, px: 0, fontWeight: 500, selectedWeight: 600 } as const;
/** `slab` and `hoverSlab`: how much of a dark or a light slab lies under a label the fill of a `Box` is too near to. */
export const ENCLOSED_TAB = { radius: 1, mx: 0.5, slab: 0.5, hoverSlab: 0.8 } as const;
/** The rule between two tabs: the divider colour at this alpha. */
export const TAB_DIVIDER_ALPHA = 0.5;

/** The inline count pill: px, but `px`, which is spacing units. */
export const COUNT_PILL = {
  height: 20,
  px: 0.875,
  radius: 999,
  fontSize: 11.5,
  fontWeight: 600,
  warningWash: 0.16,
} as const;

/** The floating badge, in px. */
export const TAB_BADGE = { right: -6, top: 4, fontSize: 12, size: 16 } as const;

/** The close affordance: `size` and its touch `target` in px, `ml` and `p` in spacing units. */
export const TAB_CLOSE = { size: 20, target: TAP_FLOOR_PX, ml: 0.5, p: 0.25, hoverWash: 0.1 } as const;

/** Between a tab's icon, text, count and close affordance, in spacing units. */
export const TAB_LABEL_GAP = 1;
/** Between the strip and the panels, in spacing units (`enclosed` has none). */
export const PANELS_GAP = 2;
export const PANEL_LOADING = { minHeight: 200, spinner: 32 } as const;
export const DISABLED_STRIP_OPACITY = 0.6;

const hasContent = ({ content }: TabItem): boolean =>
  content !== null && content !== undefined && content !== false && content !== '';

/**
 * Whether the panels box is drawn. Always, but for a `compact` strip whose tabs
 * carry no content: there the box would be an empty band under the strip.
 */
export const drawsPanels = ({ items, density }: Pick<TabsBaseProps, 'items' | 'density'>): boolean =>
  density !== 'compact' || items.some(hasContent);
