/** The web's rail, and the menus both its layouts open (FUT-8241). */
import AddIcon from '@mui/icons-material/Add';

import { destinationsWith, primaryWith } from './section-nav-ink.cases';
import { EN_US_SECTION_NAV_COPY } from '../../../../en-US.navigation';
import { SectionNav } from '../SectionNav';
import type { SectionNavMenu, SectionNavProps } from '../SectionNav.types';

export const ICON = <AddIcon />;
const act = (): void => undefined;

/** Entries of each look, as rows or as tiles. */
const entries = (id: string) => [
  { id: `${id}-lit`, label: `Lit ${id}`, icon: ICON, active: true, description: 'Where you are', onSelect: act, quietBadge: 4 },
  { id: `${id}-idle`, label: `Idle ${id}`, icon: ICON, description: 'Somewhere else', onSelect: act, badge: 3 },
  { id: `${id}-off`, label: `Off ${id}`, icon: ICON, description: 'Not now', disabled: true },
];

export const MENU: SectionNavMenu = {
  label: 'More',
  icon: ICON,
  title: 'All of it',
  groups: [
    { id: 'rows', title: 'Rows', layout: 'list', entries: entries('row') },
    { id: 'tiles', title: 'Tiles', layout: 'grid', entries: entries('tile') },
  ],
};

export const navWith = (props: Partial<SectionNavProps> & Pick<SectionNavProps, 'layout'>): React.ReactElement => (
  <SectionNav label="nav" destinations={destinationsWith(ICON)} copy={EN_US_SECTION_NAV_COPY} {...props} />
);

/** A rail with every part it has: the way back, a heading, the create button and the listed menu. */
export const rail = (props: Partial<SectionNavProps> = {}): React.ReactElement =>
  navWith({ layout: 'rail', primary: { ...MENU, label: 'Create' }, more: MENU, back: { label: 'Back', href: '/' }, heading: 'Section', ...props });

/** A rail whose primary acts is one more row. */
export const actingRail = navWith({ layout: 'rail', primary: primaryWith(ICON) });
