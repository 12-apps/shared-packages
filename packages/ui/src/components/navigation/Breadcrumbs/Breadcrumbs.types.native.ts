import type { StyleProp, ViewStyle } from 'react-native';

import type { BreadcrumbItemBase, BreadcrumbsBaseProps } from './Breadcrumbs.base';

/**
 * What a crumb's `onClick` receives. Structural, so one handler serves the
 * press of a crumb, of a hidden crumb picked from the menu, and a web click:
 * `preventDefault()` keeps the trail from moving to the crumb's `href`.
 */
export interface BreadcrumbPressEvent {
  readonly defaultPrevented?: boolean;
  preventDefault(): void;
}

export interface BreadcrumbItem extends BreadcrumbItemBase {
  /**
   * Press handler for the breadcrumb. It runs before the move to `href`, and
   * `event.preventDefault()` cancels that move.
   */
  onClick?: (event: BreadcrumbPressEvent) => void;

  /**
   * Accepted so one trail serves both renderers, and not drawn: a touch screen
   * has no hover to show a tooltip on.
   */
  tooltip?: string;
}

export interface BreadcrumbsProps extends BreadcrumbsBaseProps<BreadcrumbItem> {
  /** Added to the bar's own style. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
  'data-testid'?: string;
}
