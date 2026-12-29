import { brandFillCases, type Painted } from './brand-fill.cases';
import { avatarAccent } from '../../components/data-display/Avatar/Avatar.metrics';
import { buttonPalette } from '../../components/form/Button/Button.metrics';
import { paintFor } from '../../components/form/Button/Button.native';
import { background, contentTheme } from '../../components/layout/Box/box-colors';
import { tabsPaint, type TabsPaintArgs } from '../../components/navigation/Tabs/Tabs.paint.native';
import { inkOf } from '../../components/typography/Text/Text.ink';

const PILLS = { variant: 'pills', size: 'md', density: 'normal', color: 'primary', orientation: 'horizontal', scrollable: false, centered: false } as TabsPaintArgs;

brandFillCases('native', (theme) => {
  const { primary, text, background: ground, action } = theme.palette;
  const button = (pressed: boolean) => paintFor(theme, 'solid', 'primary', buttonPalette(theme, 'primary'), pressed);
  const pills = tabsPaint(theme, PILLS);
  const on = { selected: true, disabled: false, pressed: false, focused: false };
  const avatar = avatarAccent(theme, 'secondary');
  const source = { mode: theme.mode, text, paper: ground.paper, page: ground.default, role: primary, washes: [action.hover, action.selected] };
  const solid = background(theme, 'primary', 'solid');
  return [
    { what: 'Button', fill: button(false).container.backgroundColor, ink: (button(false).label as { color: string }).color, hover: button(true).container.backgroundColor, as: 'brand' },
    { what: 'Tabs', fill: pills.tab(on).backgroundColor, ink: pills.label(on).color, hover: pills.tab({ ...on, pressed: true }).backgroundColor, as: 'brand' },
    { what: 'Avatar', fill: avatar.main, ink: avatar.contrastText, as: 'text' },
    { what: 'Box and Text', fill: solid, ink: inkOf('primary', 'onSolid', { ...source, theme: contentTheme(theme, { bg: 'primary' }, solid) }), as: 'text' },
  ] satisfies Painted[];
});
