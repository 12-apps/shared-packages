import FirstPage from '@mui/icons-material/FirstPage';
import LastPage from '@mui/icons-material/LastPage';
import NavigateBefore from '@mui/icons-material/NavigateBefore';
import NavigateNext from '@mui/icons-material/NavigateNext';
import React from 'react';

import { PAGINATION_DEFAULTS, PAGINATION_TEST_ID } from './Pagination.base';
import type { PaginationProps } from './Pagination.types';
import { withDefaults } from '../../../utils/withDefaults';

const WEB_DEFAULTS = {
  ...PAGINATION_DEFAULTS,
  firstIcon: <FirstPage />,
  lastIcon: <LastPage />,
  previousIcon: <NavigateBefore />,
  nextIcon: <NavigateNext />,
} satisfies Partial<PaginationProps>;

export type ResolvedPaginationProps = PaginationProps &
  Required<Pick<PaginationProps, keyof typeof WEB_DEFAULTS>>;

export const resolvePaginationProps = (props: PaginationProps): ResolvedPaginationProps =>
  withDefaults(props, WEB_DEFAULTS) as ResolvedPaginationProps;

export const makeTestId =
  (dataTestId?: string) =>
  (suffix: string): string =>
    `${dataTestId || PAGINATION_TEST_ID}-${suffix}`;

// Our three sizes map onto MUI's own scale.
export const muiSizeFor = (size: string): 'small' | 'medium' | 'large' => {
  if (size === 'sm') return 'small';
  if (size === 'lg') return 'large';
  return 'medium';
};
