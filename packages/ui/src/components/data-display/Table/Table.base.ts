import type { ReactNode } from 'react';

import type { TableLabels } from '../../../copy/labels';
import type { ColorValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR.
 *
 * Imports no MUI and no react-native: it ships in both declaration outputs.
 * The web builds `TableProps` on it in `Table.types.ts` (MUI's table props,
 * the DOM row handlers and the props only the web draws); the native side
 * builds its own in `Table.types.native.ts`.
 */
export type TableDensity = 'compact' | 'normal' | 'comfortable';

export type TableSortDirection = 'asc' | 'desc';

export interface SortConfig {
  key: string;
  direction: TableSortDirection;
}

export interface FilterConfig {
  [key: string]: {
    value: unknown;
    operator?: 'equals' | 'contains' | 'startsWith' | 'endsWith' | 'gt' | 'lt' | 'gte' | 'lte';
  };
}

export interface ColumnConfig {
  key: string;
  label: string;
  sortable?: boolean;
  filterable?: boolean;
  /** A number is design px, scaled with the theme's type scale; a string is used as given. */
  width?: number | string;
  /** Design px, scaled with the theme's type scale. */
  minWidth?: number;
  priority?: number; // 1 = highest priority, higher numbers = lower priority
  align?: 'left' | 'center' | 'right';
  render?: (value: unknown, rowData: Record<string, unknown>) => ReactNode;
  filterType?: 'text' | 'number' | 'select' | 'date' | 'boolean';
  filterOptions?: { label: string; value: unknown }[];
}

/** The full house vocabulary — a stripe can take any accent, or none. */
export type TableStripeColor = ColorValue;

export type TableVariant = 'default' | 'striped' | 'glass' | 'minimal' | 'gradient';

/** A row's identity: the caller's extractor, else its `id`, else its position. */
export type TableRowKeyExtractor = (rowData: Record<string, unknown>, index: number) => string | number;

/** The three accessible names the table adds: its sort button and its two kinds of checkbox. */
export type { TableLabels };

export interface TableBaseProps {
  /**
   * The accessible names of the sort buttons and selection checkboxes. Any key
   * left out keeps its English wording; a host passes `DATA_GRID_COPY[locale]`
   * or `UI_LABELS[locale].table`.
   */
  labels?: Partial<TableLabels>;
  /**
   * What an empty result reads as. REQUIRED — the fallback was the English
   * "No data available", on the package every host renders.
   */
  emptyText: string;
  /**
   * The variant of the table
   */
  variant?: TableVariant;
  /**
   * The color for striped rows (only applies when variant is 'striped')
   * @default 'neutral'
   */
  stripeColor?: TableStripeColor;
  /**
   * Whether the table should have a glow effect
   */
  glow?: boolean;
  /**
   * Whether the table should have a pulse animation
   */
  pulse?: boolean;
  /**
   * Whether the table is in loading state
   */
  loading?: boolean;
  /**
   * The density of the table rows. Defaults to `'normal'` — NOT the host
   * theme's density: a theme density still scales row height, but only once,
   * through `rem()` (`resolveTableDensity`, FUT-2886). Pass this explicitly
   * for a deliberate, per-table density on top of that.
   */
  density?: TableDensity;
  /**
   * Whether the table header should be sticky during scroll
   */
  stickyHeader?: boolean;
  /**
   * Row selection configuration
   */
  selectable?: boolean;
  /**
   * Array of selected row keys
   */
  selectedRows?: (string | number)[];
  /**
   * Callback when row selection changes
   */
  onSelectionChange?: (selectedRows: (string | number)[]) => void;
  /**
   * Function to extract unique key from row data. Without it a row's key is
   * its `id` when present (`0` and `''` included), else `"\u0000row-<i>"`,
   * where `i` is the row's index in `data`, which no caller id equals. That
   * key survives new but equal row objects, but moves with the row's position
   * when the caller sorts, inserts or removes rows: give such rows an `id` or
   * pass `rowKeyExtractor`. `selectedRows` and `onSelectionChange` hold that
   * key; the number `1` and the string `"1"` are two keys.
   */
  rowKeyExtractor?: TableRowKeyExtractor;
  /**
   * Whether columns are sortable
   */
  sortable?: boolean;
  /**
   * Current sort configuration
   */
  sortConfig?: SortConfig;
  /**
   * Callback when sort changes
   */
  onSortChange?: (key: string, direction: TableSortDirection) => void;
  /**
   * Column configuration for advanced features
   */
  columns?: ColumnConfig[];
  /**
   * Table data for advanced features
   */
  data?: Record<string, unknown>[];
  /**
   * Whether to enable virtual scrolling for large datasets
   */
  virtualScrolling?: boolean;
  /**
   * Height of each row for virtual scrolling (default 52) — design px, scaled
   * with the theme's type scale.
   */
  rowHeight?: number;
  /**
   * Number of items to render outside visible area for virtual scrolling
   */
  overscan?: number;
  /**
   * Whether to enable responsive design features
   */
  responsive?: boolean;
  /**
   * Priority order for columns in responsive mode (1 = highest priority)
   */
  columnPriorities?: number[];
  /**
   * Whether to show column toggle menu on mobile
   */
  showColumnToggle?: boolean;
  /**
   * The scroller's height — with or without `virtualScrolling` (FUT-2677).
   * The 400 default applies only when `virtualScrolling` is on and this is
   * unset; without it, no `containerHeight` means no height at all. A number
   * is design px, scaled with the theme's type scale; a string is used as
   * given.
   */
  containerHeight?: number | string;
  /**
   * Custom loading component
   */
  loadingComponent?: ReactNode;
  /**
   * Custom empty state component
   */
  emptyStateComponent?: ReactNode;
  /**
   * Custom row renderer for advanced use cases
   */
  renderRow?: (rowData: Record<string, unknown>, index: number, isSelected: boolean) => ReactNode;
  /**
   * Custom cell renderer
   */
  renderCell?: (value: unknown, column: ColumnConfig, rowData: Record<string, unknown>, rowIndex: number) => ReactNode;
}
