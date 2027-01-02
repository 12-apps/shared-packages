import type * as React from 'react';

import type { Draws } from '../../../../test-utils/__tests__/contrast-grid';
import type { PaginationBaseProps, PaginationVariant } from '../Pagination.base';

const COLOURS = ['primary', 'secondary', 'neutral'] as const;

/** A row of pages with one picked, in each of `variants` and in each colour, and one that is off. */
export const paginationDraws = (Pagination: React.ComponentType<PaginationBaseProps>, variants: readonly PaginationVariant[]): Draws => {
  const draw = (props: Partial<PaginationBaseProps>): React.ReactElement => <Pagination pageSizeLabel="Per page" page={2} count={9} onChange={() => undefined} {...props} />;
  return {
    ...Object.fromEntries(variants.flatMap((variant) => COLOURS.map((color) => [`${variant} ${color}`, draw({ variant, color, showFirstButton: true, showPageInfo: true })]))),
    'off default': draw({ disabled: true }),
  };
};
