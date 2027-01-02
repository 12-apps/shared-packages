import type * as React from 'react';

import type { Draws } from '../../../../test-utils/__tests__/contrast-grid';
import type { BreadcrumbsBaseProps } from '../Breadcrumbs.base';

const VARIANTS = ['default', 'glass', 'elevated', 'outlined'] as const;
const COLOURS = ['primary', 'secondary', 'neutral'] as const;
const copy = { showMore: 'More', moreItems: 'More items' };
const items = [{ label: 'Home', href: '#home' }, { label: 'Shelf', href: '#shelf' }, { label: 'Row', href: '#row' }, { label: 'Here', active: true }];

/** A trail with its current crumb, in each variant and colour, whole and collapsed. */
export const breadcrumbsDraws = (Breadcrumbs: React.ComponentType<BreadcrumbsBaseProps>): Draws => {
  const draw = (props: Partial<BreadcrumbsBaseProps>): React.ReactElement => <Breadcrumbs copy={copy} items={items} {...props} />;
  return {
    ...Object.fromEntries(VARIANTS.flatMap((variant) => COLOURS.map((color) => [`${variant} ${color}`, draw({ variant, color, separatorType: 'slash' })]))),
    'cut short': draw({ maxItems: 2, collapseBehavior: 'ellipsis' }),
    collapsed: draw({ maxItems: 2, separatorType: 'chevron', showHomeIcon: true }),
  };
};
