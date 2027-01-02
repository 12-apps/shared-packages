import { drawsWhatItCannotRead } from './unreadable-nav.cases';
import { Icon } from '../../../icons/Icon.native';
import AddGlyph from '../../../icons/glyphs/Add';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { nativeShell } from '../../../test-utils/__tests__/contrast-shell.native';
import { barDraws } from '../SectionNav/__tests__/section-nav-ink.cases';
import { SECTION_NAV_INKS, SECTION_NAV_MARKS } from '../SectionNav/__tests__/section-nav-unread.cases';
import { SectionNav } from '../SectionNav/SectionNav.native';

const { bar } = barDraws(SectionNav, <Icon glyph={AddGlyph} />) as Record<'bar', React.ReactElement>;

drawsWhatItCannotRead(nativeShell, useUiTheme, { draws: { SectionNav: { element: bar } }, marks: SECTION_NAV_MARKS, inks: SECTION_NAV_INKS });
