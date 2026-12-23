/**
 * WHICH ITEMS A PAGINATION DRAWS, with no renderer.
 *
 * MUI works this out inside `usePagination`, which a native build cannot
 * import. This is the same arithmetic, item for item; `Pagination.range.test.ts`
 * holds the two together over a grid of page counts, pages and windows.
 */
export type PaginationItemType =
  | 'page'
  | 'first'
  | 'last'
  | 'next'
  | 'previous'
  | 'start-ellipsis'
  | 'end-ellipsis';

export interface PaginationItemModel {
  type: PaginationItemType;
  /** The page a press goes to; `null` for an ellipsis, which goes nowhere. */
  page: number | null;
  selected: boolean;
  disabled: boolean;
}

export interface PaginationRangeOptions {
  page: number;
  count: number;
  boundaryCount: number;
  siblingCount: number;
  showFirstButton: boolean;
  showLastButton: boolean;
  hidePrevButton: boolean;
  hideNextButton: boolean;
  disabled: boolean;
}

const range = (start: number, end: number): number[] =>
  Array.from({ length: Math.max(0, end - start + 1) }, (_, i) => start + i);

type PageOrGap = number | 'start-ellipsis' | 'end-ellipsis';

/** The gap after the first pages: an ellipsis, the one page it would hide, or nothing. */
function startGap(boundary: number, count: number, siblingsStart: number): PageOrGap[] {
  if (siblingsStart > boundary + 2) return ['start-ellipsis'];
  return boundary + 1 < count - boundary ? [boundary + 1] : [];
}

/** The gap before the last pages, the same way. */
function endGap(boundary: number, count: number, siblingsEnd: number): PageOrGap[] {
  if (siblingsEnd < count - boundary - 1) return ['end-ellipsis'];
  return count - boundary > boundary ? [count - boundary] : [];
}

/** The page numbers and the ellipses between them, first to last. */
export function paginationPages(
  page: number,
  count: number,
  boundary: number,
  sibling: number,
): PageOrGap[] {
  // The window keeps its width near either end, so the row does not jump about.
  const siblingsStart = Math.max(
    Math.min(page - sibling, count - boundary - sibling * 2 - 1),
    boundary + 2,
  );
  const siblingsEnd = Math.min(
    Math.max(page + sibling, boundary + sibling * 2 + 2),
    count - boundary - 1,
  );
  return [
    ...range(1, Math.min(boundary, count)),
    ...startGap(boundary, count, siblingsStart),
    ...range(siblingsStart, siblingsEnd),
    ...endGap(boundary, count, siblingsEnd),
    ...range(Math.max(count - boundary + 1, boundary + 1), count),
  ];
}

/** Every item in drawing order: the step buttons, the pages and the ellipses. */
export function paginationItems(options: PaginationRangeOptions): PaginationItemModel[] {
  const { page, count, disabled } = options;
  const atStart = disabled || page <= 1;
  const atEnd = disabled || page >= count;
  const step = (type: PaginationItemType, to: number, off: boolean): PaginationItemModel => ({
    type,
    page: to,
    selected: false,
    disabled: off,
  });

  return [
    ...(options.showFirstButton ? [step('first', 1, atStart)] : []),
    ...(options.hidePrevButton ? [] : [step('previous', page - 1, atStart)]),
    ...paginationPages(page, count, options.boundaryCount, options.siblingCount).map(
      (item): PaginationItemModel =>
        typeof item === 'number'
          ? { type: 'page', page: item, selected: item === page, disabled }
          : { type: item, page: null, selected: false, disabled },
    ),
    ...(options.hideNextButton ? [] : [step('next', page + 1, atEnd)]),
    ...(options.showLastButton ? [step('last', count, atEnd)] : []),
  ];
}
