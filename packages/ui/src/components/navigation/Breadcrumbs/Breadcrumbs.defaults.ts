import type { BreadcrumbsBaseProps } from './Breadcrumbs.base';

type BreadcrumbsDefaultedKeys =
  | 'variant'
  | 'separatorType'
  | 'maxItems'
  | 'showHomeIcon'
  | 'size'
  | 'color'
  | 'elevation'
  | 'collapseBehavior'
  | 'mobileMaxItems';

type BreadcrumbsDefaults = Required<Pick<BreadcrumbsBaseProps, BreadcrumbsDefaultedKeys>>;

const BREADCRUMBS_DEFAULTS: BreadcrumbsDefaults = {
  variant: 'default',
  separatorType: 'default',
  maxItems: 8,
  showHomeIcon: true,
  size: 'md',
  color: 'neutral',
  elevation: 1,
  collapseBehavior: 'menu',
  mobileMaxItems: 3 };

// Strips explicitly-undefined props before the merge, so `prop={undefined}` still
// falls back to the default exactly as a destructuring default would. Applied as
// a merge rather than destructuring defaults, which would otherwise put nine
// branches into the component's own complexity budget.
export const resolveBreadcrumbsProps = <P extends object>(props: P): P & BreadcrumbsDefaults =>
  ({
    ...BREADCRUMBS_DEFAULTS,
    ...Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined)) }) as P &
    BreadcrumbsDefaults;

// The same conditional test id was written at each crumb variant. An item that
// names its OWN id wins: see `BreadcrumbItemBase.dataTestId`.
export const makeTestId =
  (dataTestId?: string) =>
  (suffix: string, own?: string): string =>
    own ?? (dataTestId ? `${dataTestId}-${suffix}` : `breadcrumbs-${suffix}`);
