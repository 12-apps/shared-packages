import { drawsWhatItCannotRead } from './unreadable-nav.cases';
import { Icon } from '../../../icons/Icon.native';
import AddGlyph from '../../../icons/glyphs/Add';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { nativeShell } from '../../../test-utils/__tests__/contrast-shell.native';
import { barDraws as menubarDraws, FILLED, SEE_THROUGH } from '../../form/Menubar/__tests__/menubar.cases';
import { MENUBAR_INKS, MENUBAR_MARKS } from '../../form/Menubar/__tests__/menubar-unread.cases';
import { Menubar, MenubarGroup } from '../../form/Menubar/Menubar.native';
import { barDraws } from '../SectionNav/__tests__/section-nav-ink.cases';
import { SECTION_NAV_INKS, SECTION_NAV_MARKS } from '../SectionNav/__tests__/section-nav-unread.cases';
import { SectionNav } from '../SectionNav/SectionNav.native';

const { bar } = barDraws(SectionNav, <Icon glyph={AddGlyph} />) as Record<'bar', React.ReactElement>;

drawsWhatItCannotRead(nativeShell, useUiTheme, {
  draws: {
    SectionNav: { element: bar },
    'every bar of menus': { element: <>{Object.values(menubarDraws(Menubar, { ...FILLED, ...SEE_THROUGH }))}</> },
    'a group of a bar': { element: <MenubarGroup label="Group" items={[]} /> },
  },
  marks: { ...SECTION_NAV_MARKS, ...MENUBAR_MARKS },
  inks: { ...SECTION_NAV_INKS, ...MENUBAR_INKS },
});
