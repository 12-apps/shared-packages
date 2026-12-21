import type { PaginationProps as MuiPaginationProps } from '@mui/material/Pagination/index.js';

import type { PaginationBaseProps } from './Pagination.base';

export interface PaginationProps
  extends Omit<MuiPaginationProps, keyof PaginationBaseProps>,
    PaginationBaseProps<React.ChangeEvent<unknown>> {
  /**
   * Custom class name
   */
  className?: string;
}
