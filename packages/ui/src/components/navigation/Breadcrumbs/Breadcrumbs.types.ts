import type { BreadcrumbsProps as MuiBreadcrumbsProps } from '@mui/material/Breadcrumbs/index.js';

import type { BreadcrumbItemBase, BreadcrumbsBaseProps } from './Breadcrumbs.base';

export interface BreadcrumbItem extends BreadcrumbItemBase {
  /**
   * Click handler for the breadcrumb
   */
  onClick?: (event: React.MouseEvent<HTMLAnchorElement | HTMLSpanElement>) => void;

  /**
   * Tooltip text to display on hover
   */
  tooltip?: string;
}

export interface BreadcrumbsProps
  extends Omit<MuiBreadcrumbsProps, keyof BreadcrumbsBaseProps>,
    BreadcrumbsBaseProps<BreadcrumbItem> {}
