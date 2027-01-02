/**
 * THE NUMBERS BOTH `Pagination` RENDERERS READ, in design px unless the name
 * says spacing units. The web multiplies the px out to rem.
 */

/** One scale for every place that sizes something off the same prop. */
export const scaleFor = <T>(size: string, scale: [T, T, T]): T => {
  if (size === 'sm') return scale[0];
  if (size === 'lg') return scale[2];
  return scale[1];
};

export interface PaginationItemSize {
  fontSize: number;
  /** The item's height, and the least it is wide. */
  side: number;
  /** In spacing units: above and below, then either side. */
  padding: { y: number; x: number };
}

/** Any other size is drawn at MUI's own medium, {@link MUI_PAGINATION_ITEM}. */
export const PAGINATION_ITEM_SIZE: Readonly<Record<'sm' | 'lg', PaginationItemSize>> = {
  sm: { fontSize: 14, side: 28, padding: { y: 0.25, x: 0.5 } },
  lg: { fontSize: 18, side: 44, padding: { y: 1, x: 1.5 } },
};

/** What MUI's `PaginationItem` brings and the web leaves as it is. */
export const MUI_PAGINATION_ITEM = {
  fontSize: 14,
  side: 32,
  paddingX: 6,
  /** Either side of an item, small and then every other size. */
  marginX: { small: 1, rest: 3 },
  icon: 24,
  borderWidth: 1,
  /** The outlined item's line, over black or white by mode. */
  borderAlpha: 0.23,
  selectedBorderAlpha: 0.5,
  /** The wash of the current page under the keyboard's focus, by mode. */
  focusAlpha: { light: 0.24, dark: 0.36 },
  disabledOpacity: 0.38,
} as const;

/** The diameter of a rounded item, and the one a dot asks for, by size. */
export const ROUNDED_SIDE: [number, number, number] = [28, 36, 44];
export const DOT_SIDE: [number, number, number] = [8, 10, 12];
/** The wash of a dot that is not the current page, over `text.secondary`. */
export const DOT_ALPHA = 0.3;

/** Between items, in spacing units. */
export const paginationGap = (variant: string | undefined): number => (variant === 'minimal' ? 0.5 : 1);

/** Between the select, the control and the page info, in spacing units. */
export const PAGINATION_BLOCK_GAP = 1;

/** In spacing units. */
export const DEFAULT_ITEM_RADIUS = 1;
export const MINIMAL_ITEM_RADIUS = 0.5;
export const MINIMAL_ITEM_PADDING = { y: 0.5, x: 1 } as const;

export const PAGINATION_WEIGHT = 500;
/** The current page of `minimal`: a heavier number over a short line. */
export const MINIMAL_SELECTED = { weight: 600, line: { width: '60%', height: 2, radius: 1 } } as const;

export interface SelectedLift {
  offsetY: number;
  blur: number;
  alpha: number;
  scale: number;
}

/** How the current page stands off the row; `minimal` is flat. */
export const SELECTED_LIFT = {
  default: { offsetY: 4, blur: 12, alpha: 0.3, scale: 1 },
  rounded: { offsetY: 6, blur: 20, alpha: 0.3, scale: 1.05 },
} as const satisfies Record<string, SelectedLift>;
export const DOT_SELECTED_SCALE = 1.2;

/** The primary wash under the pointer on the web, under the finger on native. */
export const POINTER_WASH = { default: 0.08, rounded: 0.08, dots: 0.5, minimal: 0.04 } as const;

export const ITEMS_PER_PAGE_MIN_WIDTH = 80;
export const ITEMS_PER_PAGE_FONT: [number, number, number] = [14, 16, 18];
export const PAGE_INFO_FONT: [number, number, number] = [12, 14, 16];
