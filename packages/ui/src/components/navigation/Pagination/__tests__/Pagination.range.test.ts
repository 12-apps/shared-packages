import usePagination from '@mui/material/usePagination';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { paginationItems, paginationPages, type PaginationRangeOptions } from '../Pagination.range';

/** What MUI draws for the same options, without its click handlers. */
function muiItems(options: PaginationRangeOptions) {
  const { result, unmount } = renderHook(() => usePagination(options));
  unmount();
  return result.current.items.map(({ type, page, selected, disabled }) => ({ type, page, selected, disabled }));
}

const REST = {
  showFirstButton: false,
  showLastButton: false,
  hidePrevButton: false,
  hideNextButton: false,
  disabled: false,
};

describe('paginationItems', () => {
  it.each([0, 1, 2, 3])('draws the items MUI draws, with a boundary of %i', (boundaryCount) => {
    for (const siblingCount of [0, 1, 2]) {
      for (const count of [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 12, 25]) {
        for (let page = 1; page <= Math.max(1, count); page += 1) {
          const options = { ...REST, page, count, boundaryCount, siblingCount };
          expect(paginationItems(options), JSON.stringify(options)).toEqual(muiItems(options));
        }
      }
    }
  });

  it('draws and disables the step buttons as MUI does', () => {
    for (let flags = 0; flags < 32; flags += 1) {
      const on = (bit: number): boolean => Math.floor(flags / 2 ** bit) % 2 === 1;
      for (const page of [1, 4, 8]) {
        const options = {
          page,
          count: 8,
          boundaryCount: 1,
          siblingCount: 1,
          showFirstButton: on(0),
          showLastButton: on(1),
          hidePrevButton: on(2),
          hideNextButton: on(3),
          disabled: on(4),
        };
        expect(paginationItems(options), JSON.stringify(options)).toEqual(muiItems(options));
      }
    }
  });

  it('writes a hidden page out when the ellipsis would hide only that one', () => {
    expect(paginationPages(4, 10, 1, 1)).toEqual([1, 2, 3, 4, 5, 'end-ellipsis', 10]);
    expect(paginationPages(5, 10, 1, 1)).toEqual([1, 'start-ellipsis', 4, 5, 6, 'end-ellipsis', 10]);
  });
});
