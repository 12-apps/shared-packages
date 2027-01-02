/** The web `Breadcrumbs`: each line, ring, glow, ground and wash is the theme's, on the part that wears it (FUT-8234). */
import { useTheme } from '@mui/material/styles/index.js';

import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { BORDER, GROUND, OUTLINE, SHADOW, wearsItsPaints } from '../../../../test-utils/__tests__/worn-paint';
import { Breadcrumbs } from '../Breadcrumbs';
import type { BreadcrumbsBaseProps } from '../Breadcrumbs.base';
import { crumbMenu, currentCrumb, glassBar, linkCrumb } from '../Breadcrumbs.paint';

const items = [{ label: 'Home', href: '#home' }, { label: 'Shelf', href: '#shelf' }, { label: 'Here', active: true }];
const trail = (variant: BreadcrumbsBaseProps['variant'], props: Partial<BreadcrumbsBaseProps> = {}): React.ReactElement => (
  <Breadcrumbs copy={{ showMore: 'More', moreItems: 'More items' }} items={items} variant={variant} dataTestId="trail" {...props} />
);
const BAR = '[data-testid="trail"]';
const LINK = '[data-testid="trail-link-0"]';
const HERE = '[data-testid="trail-item-2"]';
const LINE = '[data-testid="folded-collapsed-item-0"]';
const menu = (): Element | null | undefined => document.querySelector(LINE)?.parentElement;

wearsItsPaints(webShell, useTheme, {
  draws: () => ({
    default: trail('default'),
    glass: trail('glass'),
    outlined: trail('outlined'),
    menu: trail('default', { maxItems: 2, items: [...items.slice(0, 2), { label: 'Row', href: '#row' }, ...items.slice(2)], dataTestId: 'folded' }),
  }),
  opens: '[data-testid="folded-collapsed-menu"]',
  wears: {
    "the glass bar's ground": { on: 'glass', part: BAR, by: GROUND, is: (theme) => glassBar(theme).ground },
    "the glass bar's line": { on: 'glass', part: BAR, by: BORDER, is: (theme) => glassBar(theme).line },
    "the glass bar's shadow and light": { on: 'glass', part: BAR, by: SHADOW, is: (theme) => [glassBar(theme).shadow, glassBar(theme).light] },
    "the outlined bar's line": { on: 'outlined', part: BAR, by: BORDER, is: (theme) => theme.palette.divider },
    "the current crumb's line on glass": { on: 'glass', part: HERE, by: BORDER, is: (theme) => currentCrumb(theme, 'glass').line },
    "a link's ring": { on: 'default', part: LINK, by: OUTLINE, state: 'focus-visible', is: (theme) => linkCrumb(theme, 'default').ring, mark: true },
    "a link's ring on glass": { on: 'glass', part: LINK, by: OUTLINE, state: 'focus-visible', is: (theme) => linkCrumb(theme, 'glass').ring, mark: true },
    "a link's wash under the focus": { on: 'default', part: LINK, by: GROUND, state: 'focus-visible', is: (theme) => linkCrumb(theme, 'default').focus.ground },
    "a pressed link's wash": { on: 'default', part: LINK, by: GROUND, state: 'active', is: (theme) => linkCrumb(theme, 'default').pressed.ground },
    'the glass bar under a pointer': { on: 'glass', part: BAR, by: GROUND, state: 'hover', is: (theme) => glassBar(theme).hover },
    "the glass bar's shadow under a pointer": { on: 'glass', part: BAR, by: SHADOW, state: 'hover', is: (theme) => glassBar(theme).lifted },
    "a link's wash under a pointer": { on: 'default', part: LINK, by: GROUND, state: 'hover', is: (theme) => linkCrumb(theme, 'default').hover.ground },
    "a link's sheen on glass": { on: 'glass', part: LINK, pseudo: 'before', by: GROUND, is: (theme) => linkCrumb(theme, 'glass').sheen },
    "the current crumb's wash on glass": { on: 'glass', part: HERE, by: GROUND, is: (theme) => [currentCrumb(theme, 'glass').from, currentCrumb(theme, 'glass').to] },
    "the menu's ground": { on: 'menu', part: menu, by: GROUND, is: (theme) => crumbMenu(theme).ground },
    "a menu line's word": { on: 'menu', part: LINE, by: ['color'], is: (theme) => crumbMenu(theme).ink },
    "a menu line's wash under a pointer": { on: 'menu', part: LINE, by: GROUND, state: 'hover', is: (theme) => crumbMenu(theme).hover.ground },
    "a menu line's word under a pointer": { on: 'menu', part: LINE, by: ['color'], state: 'hover', is: (theme) => crumbMenu(theme).hover.ink },
  },
});
