import type { ReactNode } from 'react';

/**
 * THE `VirtualList` AND `VirtualGrid` CONTRACT BOTH RENDERERS HONOUR: the
 * items, the sizes in design px, and the maths that turns them into rows and
 * columns. No MUI, no react-native and no DOM type here: this file ships in
 * both declaration outputs. Each renderer gives `renderItem`'s `style` its own
 * type (`CSSProperties` on the web, `ViewStyle` on native).
 */
export type VirtualListVariant = 'fixed' | 'variable' | 'grid';

export interface VirtualListItem {
  id: string | number;
  /** This item's own height, for a `variable` list — design px, scaled with the theme's type scale. */
  height?: number;
  data?: unknown;
}

/** The height of a row nobody sized, in design px. */
export const DEFAULT_ITEM_HEIGHT = 40;
/** The rows drawn past each edge of the viewport when the caller sets none. */
export const DEFAULT_OVERSCAN = 5;
/** What an unset `columnWidth` is shared out of when the width is not a design-px number. */
export const FALLBACK_GRID_WIDTH = 300;

export interface VirtualListBaseProps<Style> {
  items: VirtualListItem[];
  variant?: VirtualListVariant;
  /** The viewport's height — design px, scaled with the theme's type scale. */
  height: number;
  /**
   * The viewport's width. A number of 1 or less is a fraction of the parent (as
   * in `sx`); a larger number is design px, scaled with the theme's type scale; a string is used as given.
   */
  width?: number | string;
  /** Every row's height in a `fixed` list (default 40) — design px, scaled with the theme's type scale. */
  itemHeight?: number;
  /** The height assumed for a `variable` item that declares none (default 40) — design px, scaled with the theme's type scale. */
  estimatedItemHeight?: number;
  overscan?: number; // Number of items to render outside visible area
  renderItem: (params: { item: VirtualListItem; index: number; style: Style }) => ReactNode;
  onScroll?: (scrollTop: number) => void;
  'data-testid'?: string;
  'aria-label'?: string;
}

export interface VirtualGridBaseProps<Style> {
  items: VirtualListItem[];
  /** The viewport's height — design px, scaled with the theme's type scale. */
  height: number;
  /**
   * The viewport's width. A number of 1 or less is a fraction of the parent (as
   * in `sx`); a larger number is design px, scaled with the theme's type scale, and also what an unset
   * `columnWidth` is shared out of; a string is used as given.
   */
  width?: number | string;
  columnCount: number;
  /** Every row's height — design px, scaled with the theme's type scale. */
  rowHeight: number;
  /** Every column's width — design px, scaled with the theme's type scale. */
  columnWidth?: number;
  /** The space between two rows and between two columns — design px, scaled with the theme's type scale. */
  gap?: number;
  overscan?: number;
  renderItem: (params: {
    item: VirtualListItem;
    index: number;
    columnIndex: number;
    rowIndex: number;
    style: Style;
  }) => ReactNode;
  onScroll?: (scrollTop: number, scrollLeft: number) => void;
  'data-testid'?: string;
  'aria-label'?: string;
}

type ItemSize = (index: number) => number;

/** Every item's height, its offset from the top, and their sum — all in DESIGN px. */
export interface DesignHeights {
  size: ItemSize;
  offset: ItemSize;
  total: number;
}

/**
 * Fixed lists know every height up front; variable ones take the item's own
 * declared height and otherwise the estimate. Offsets are running sums, so an
 * offset is a lookup rather than a walk from the top.
 */
export function designHeights(
  items: readonly VirtualListItem[],
  variant: VirtualListVariant,
  fixed: number,
  estimated: number,
): DesignHeights {
  if (variant !== 'variable') {
    return { size: () => fixed, offset: (index) => index * fixed, total: items.length * fixed };
  }

  const size = (index: number): number => items[index]?.height || estimated;
  const starts = [0];
  for (let i = 0; i < items.length; i++) {
    starts.push((starts[i] ?? 0) + size(i));
  }
  return { size, offset: (index) => starts[index] ?? 0, total: starts[items.length] ?? 0 };
}

/** One column's width when `columnCount` columns and their gaps share `containerWidth`. */
export function shareColumnWidth(containerWidth: number, columnCount: number, gap: number): number {
  return (containerWidth - (columnCount - 1) * gap) / columnCount;
}
