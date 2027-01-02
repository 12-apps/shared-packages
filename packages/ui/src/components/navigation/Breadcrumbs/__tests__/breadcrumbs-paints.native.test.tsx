/** The native `Breadcrumbs`: each line, ring, glow, ground and wash is the theme's, on the part that wears it (FUT-8234). */
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { BORDER, GROUND, OUTLINE, SHADOW, wearsItsPaints } from '../../../../test-utils/__tests__/worn-paint';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import type { BreadcrumbsBaseProps } from '../Breadcrumbs.base';
import { Breadcrumbs } from '../Breadcrumbs.native';
import { currentCrumb, glassBar, linkCrumb } from '../Breadcrumbs.paint';

const items = [{ label: 'Home', href: '#home' }, { label: 'Shelf', href: '#shelf' }, { label: 'Here', active: true }];
const trail = (variant: BreadcrumbsBaseProps['variant'], props: Partial<BreadcrumbsBaseProps> = {}): React.ReactElement => (
  <Breadcrumbs copy={{ showMore: 'More', moreItems: 'More items' }} items={items} variant={variant} dataTestId="trail" {...props} />
);
const BAR = '[data-testid="trail"]';
const LINK = '[data-testid="trail-link-0"]';
const HERE = '[data-testid="trail-item-2"]';

wearsItsPaints(nativeShell, useUiTheme, {
  draws: () => ({ default: trail('default'), glass: trail('glass'), elevated: trail('elevated'), outlined: trail('outlined') }),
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
    "the elevated bar's ground": { on: 'elevated', part: BAR, by: GROUND, is: (theme) => theme.palette.background.paper },
    "the current crumb's wash on glass": { on: 'glass', part: HERE, by: GROUND, is: (theme) => currentCrumb(theme, 'glass').between },
  },
});
