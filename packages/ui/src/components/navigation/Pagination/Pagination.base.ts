import type { ReactNode } from 'react';

import type { PaginationItemType } from './Pagination.range';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH `Pagination` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 * `Event` is what the renderer hands `onChange` first: a DOM change event on
 * the web, a press on a device.
 */
export type PaginationVariant = 'default' | 'rounded' | 'dots' | 'minimal';
export type PaginationColor = Extract<ColorValue, 'primary' | 'secondary' | 'neutral'>;

export interface PaginationBaseProps<Event = unknown> {
  /** The label in front of the page-size select. REQUIRED. */
  pageSizeLabel: string;
  /**
   * The variant of the pagination
   */
  variant?: PaginationVariant;

  /**
   * Size of the pagination buttons
   */
  size?: SizeValue;

  /**
   * Current page number
   */
  page: number;

  /**
   * Total number of pages
   */
  count: number;

  /**
   * Callback when page changes
   */
  onChange: (event: Event, page: number) => void;

  /**
   * Number of always visible pages at the beginning and end
   */
  boundaryCount?: number;

  /**
   * Number of always visible pages before and after the current page
   */
  siblingCount?: number;

  /**
   * Whether to hide the next-page button
   */
  hideNextButton?: boolean;

  /**
   * Whether to hide the previous-page button
   */
  hidePrevButton?: boolean;

  /**
   * Whether to show first and last page buttons
   */
  showFirstButton?: boolean;

  /**
   * Whether to show last page button
   */
  showLastButton?: boolean;

  /**
   * Custom first button icon
   */
  firstIcon?: ReactNode;

  /**
   * Custom last button icon
   */
  lastIcon?: ReactNode;

  /**
   * Custom previous button icon
   */
  previousIcon?: ReactNode;

  /**
   * Custom next button icon
   */
  nextIcon?: ReactNode;

  /**
   * Whether the pagination is disabled
   */
  disabled?: boolean;

  /**
   * Custom color for the active page
   */
  /** `neutral` is what MUI spells `standard`; it is translated at the boundary. */
  color?: PaginationColor;

  /**
   * Whether to show page info text
   */
  showPageInfo?: boolean;

  /**
   * Custom page info format function
   */
  pageInfoFormat?: (page: number, count: number) => string;

  /**
   * Whether to show items per page selector (for dots variant)
   */
  showItemsPerPage?: boolean;

  /**
   * Items per page options (for dots variant)
   */
  itemsPerPageOptions?: number[];

  /**
   * Current items per page (for dots variant)
   */
  itemsPerPage?: number;

  /**
   * Callback when items per page changes (for dots variant)
   */
  onItemsPerPageChange?: (itemsPerPage: number) => void;

  /**
   * What a screen reader hears for an item. English by default, as on the web.
   */
  getItemAriaLabel?: (type: PaginationItemType, page: number | null, selected: boolean) => string;

  /** What the control is called, for a screen reader; "pagination navigation" by default. */
  'aria-label'?: string;

  /**
   * Test ID for component testing
   */
  dataTestId?: string;
}

type DefaultedKey =
  | 'variant'
  | 'size'
  | 'boundaryCount'
  | 'siblingCount'
  | 'hideNextButton'
  | 'hidePrevButton'
  | 'showFirstButton'
  | 'showLastButton'
  | 'disabled'
  | 'color'
  | 'showPageInfo'
  | 'pageInfoFormat'
  | 'showItemsPerPage'
  | 'itemsPerPageOptions'
  | 'itemsPerPage';

/** Every default but the four icons, which each renderer draws its own way. */
export const PAGINATION_DEFAULTS: Required<Pick<PaginationBaseProps, DefaultedKey>> = {
  variant: 'default',
  size: 'md',
  boundaryCount: 1,
  siblingCount: 1,
  hideNextButton: false,
  hidePrevButton: false,
  showFirstButton: false,
  showLastButton: false,
  disabled: false,
  color: 'primary',
  showPageInfo: false,
  pageInfoFormat: (page: number, count: number) => `Page ${page} of ${count}`,
  showItemsPerPage: false,
  itemsPerPageOptions: [10, 25, 50, 100],
  itemsPerPage: 10,
};

/**
 * `props` over `defaults`, an explicit `undefined` falling back as a
 * destructuring default would. A merge rather than defaults in the signature,
 * which would put one branch per prop into the component's complexity budget.
 */
export function withDefaults<P extends object, D extends object>(props: P, defaults: D): P & D {
  return {
    ...defaults,
    ...Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined)),
  } as P & D;
}

/** The root's test id when the caller gives none; every part's id follows it. */
export const PAGINATION_TEST_ID = 'pagination';

const STEP_SUFFIX: Partial<Record<PaginationItemType, string>> = {
  first: 'first',
  last: 'last',
  previous: 'prev',
  next: 'next',
};

/** `page-3`, `prev`…; an ellipsis has no id of its own. */
export const itemTestSuffix = (type: PaginationItemType, page: number | null): string | undefined =>
  type === 'page' ? `page-${page}` : STEP_SUFFIX[type];

/** The control's own name, as MUI's `Pagination` spells it. */
export const PAGINATION_LABEL = 'pagination navigation';

/** MUI's own words for an item: `Go to page 4`, `page 5` when it is the current one, `Go to next page`. */
export const defaultItemLabel = (type: PaginationItemType, page: number | null, selected: boolean): string => {
  if (type === 'page') return selected ? `page ${page}` : `Go to page ${page}`;
  return `Go to ${type} page`;
};
