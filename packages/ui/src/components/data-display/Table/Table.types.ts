import type { TableProps as MuiTableProps } from '@mui/material/Table/index.js';
import type React from 'react';

import type {
  ColumnConfig,
  FilterConfig,
  SortConfig,
  TableBaseProps,
  TableDensity,
  TableLabels,
  TableRowKeyExtractor,
  TableSection,
} from './Table.base';

export type {
  ColumnConfig,
  FilterConfig,
  SortConfig,
  TableBaseProps,
  TableDensity,
  TableLabels,
  TableRowKeyExtractor,
  TableSection,
  TableSortDirection,
  TableStripeColor,
  TableVariant,
  TableVerticalAlign,
} from './Table.base';

export interface VirtualScrollConfig {
  enabled: boolean;
  rowHeight: number;
  overscan?: number; // Number of items to render outside visible area
  estimatedRowHeight?: number;
}

export interface ResponsiveConfig {
  enabled: boolean;
  columnPriorities?: number[]; // Priority order for columns
  breakpoints?: {
    hideColumns?: {
      xs?: number[]; // Column indices to hide on extra small screens
      sm?: number[]; // Column indices to hide on small screens
      md?: number[]; // Column indices to hide on medium screens
    };
  };
}

export interface SelectionConfig {
  enabled: boolean;
  selectedRows: (string | number)[];
  onSelectionChange: (selectedRows: (string | number)[]) => void;
  selectAllEnabled?: boolean;
  rowKeyExtractor?: TableRowKeyExtractor;
}

/**
 * The web table: the shared contract (`Table.base.ts`), MUI's own table
 * props, the DOM row handlers, and the props only the web draws.
 */
export interface TableProps extends TableBaseProps, Omit<MuiTableProps, 'variant'> {
  /**
   * Whether table rows should be hoverable
   */
  hoverable?: boolean;

  /**
   * Handler for row click
   */
  onRowClick?: (event: React.MouseEvent<globalThis.HTMLTableRowElement>, rowData: Record<string, unknown>) => void;

  /**
   * Handler for row focus
   */
  onRowFocus?: (event: React.FocusEvent<globalThis.HTMLTableRowElement>, rowData: Record<string, unknown>) => void;

  /**
   * Handler for row blur
   */
  onRowBlur?: (event: React.FocusEvent<globalThis.HTMLTableRowElement>, rowData: Record<string, unknown>) => void;

  /**
   * Whether columns are filterable
   */
  filterable?: boolean;

  /**
   * Current filter configuration
   */
  filterConfig?: FilterConfig;

  /**
   * Callback when filter changes
   */
  onFilterChange?: (filterConfig: FilterConfig) => void;

  /**
   * Custom breakpoints for responsive behavior
   */
  responsiveBreakpoints?: {
    xs?: number; // pixel width
    sm?: number;
    md?: number;
    lg?: number;
  };

  /**
   * Whether to enable keyboard navigation
   */
  keyboardNavigation?: boolean;

  /**
   * Whether to enable row drag and drop
   */
  draggableRows?: boolean;

  /**
   * Callback when rows are reordered
   */
  onRowsReorder?: (fromIndex: number, toIndex: number) => void;

  /**
   * Fixed columns configuration
   */
  fixedColumns?: {
    left?: number; // Number of columns to fix on the left
    right?: number; // Number of columns to fix on the right
  };

  /**
   * Custom styling for different row states
   */
  rowStyleConfig?: {
    selected?: React.CSSProperties;
    hover?: React.CSSProperties;
    focused?: React.CSSProperties;
  };
}


// Component prop interfaces for internal use
export interface TableHeaderProps {
  columns: ColumnConfig[];
  data: Record<string, unknown>[];
  sortable?: boolean;
  sortConfig?: SortConfig;
  onSortChange?: (key: string, direction: 'asc' | 'desc') => void;
  selectable?: boolean;
  selectedRows?: (string | number)[];
  onSelectAll?: (selected: boolean) => void;
  labels?: Partial<TableLabels>;
  density?: TableDensity;
  stickyHeader?: boolean;
  /** The `<thead>`, so the virtual window can subtract its height from the scroller's offset. */
  headRef?: React.Ref<globalThis.HTMLTableSectionElement>;
}

/**
 * The rows a virtualised body mounts. Computed by `useVirtualScrolling` in the
 * table, which owns the one scroll container, and handed down to the body.
 *
 * The mounted rows stay in the table's flow, between two spacer rows standing
 * in for the rows above and below the window (FUT-2668).
 */
export interface VirtualWindow {
  startIndex: number;
  endIndex: number;
  items: Record<string, unknown>[];
  /** The rows above the window — `startIndex × rowHeight` — in design px. */
  offsetY: number;
  /** The rows below the window — `(total − endIndex) × rowHeight` — in design px. */
  trailingPx: number;
}

export interface TableBodyProps {
  data: Record<string, unknown>[];
  /** The same rows in their groups, when the table has sections. */
  sections?: TableSection[];
  rowTestId?: TableBaseProps['rowTestId'];
  columns: ColumnConfig[];
  selectedRows?: (string | number)[];
  onRowClick?: (event: React.MouseEvent<globalThis.HTMLTableRowElement>, rowData: Record<string, unknown>) => void;
  onRowFocus?: (event: React.FocusEvent<globalThis.HTMLTableRowElement>, rowData: Record<string, unknown>) => void;
  onRowBlur?: (event: React.FocusEvent<globalThis.HTMLTableRowElement>, rowData: Record<string, unknown>) => void;
  onSelectionChange?: (rowKey: string | number, selected: boolean) => void;
  rowKeyExtractor?: (rowData: Record<string, unknown>, index: number) => string | number;
  density?: TableDensity;
  selectable?: boolean;
  hoverable?: boolean;
  renderRow?: (rowData: Record<string, unknown>, index: number, isSelected: boolean) => React.ReactNode;
  renderCell?: (value: unknown, column: ColumnConfig, rowData: Record<string, unknown>, rowIndex: number) => React.ReactNode;
  /** Set only when the body is virtualised: the rows in view and where they sit. */
  virtualWindow?: VirtualWindow;
  rowHeight?: number;
  labels?: Partial<TableLabels>;
}

export interface VirtualTableBodyProps extends TableBodyProps {
  virtualScrolling: true;
  containerHeight: number;
  rowHeight: number;
}

export interface ResponsiveTableProps {
  responsive: boolean;
  columnPriorities?: number[];
  responsiveBreakpoints?: {
    xs?: number;
    sm?: number;
    md?: number;
    lg?: number;
  };
  showColumnToggle?: boolean;
  columns: ColumnConfig[];
  onColumnVisibilityChange?: (columnIndex: number, visible: boolean) => void;
}