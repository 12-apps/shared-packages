/** The two menus a web `SectionNav` opens: each entry's ground and ring is the theme's (FUT-8241). */
import { useTheme } from '@mui/material/styles/index.js';

import { ICON, MENU, navWith } from './section-nav-menus.cases';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { GROUND, type Inside, OUTLINE, wearsItsPaints, type Worn } from '../../../../test-utils/__tests__/worn-paint';
import { rowWashes } from '../../../../tokens/drawn-in';
import type { UiTheme } from '../../../../tokens/theme';
import type { SectionNavProps } from '../SectionNav.types';
import { createEntry, navRing } from '../SectionNav.paint';

const heard = (at: React.ReactNode) => [{ id: 'heard', label: 'Heard', icon: at, onSelect: () => undefined }];
const ringed = { by: OUTLINE, state: 'focus-visible', mark: true } as const;
const washes = ({ palette }: UiTheme) => rowWashes(palette.primary.main);

/** One nav, its menu open, and what is worn in it. */
const opens = (opener: string, nav: Partial<SectionNavProps> & Pick<SectionNavProps, 'layout'>, wears: Record<string, Omit<Worn, 'on' | 'inside'>>): void =>
  wearsItsPaints(webShell, useTheme, {
    draws: (At: Inside) => ({ nav: navWith({ ...nav, destinations: heard(<At as="in nav" />) }) }),
    opens: `[data-testid="${opener}"]`,
    wears: Object.fromEntries(Object.entries(wears).map(([name, worn]) => [name, { on: 'nav', inside: 'in nav', ...worn }])),
  });

const inSheet = (entry: string): string => `[data-testid="section-nav-more-sheet-entry-${entry}"]`;
const inMenu = (entry: string): string => `[data-testid="section-nav-primary-entry-${entry}"]`;

opens(
  'section-nav-more',
  { layout: 'bar', more: MENU },
  Object.fromEntries(
    ['row', 'tile'].flatMap((kind) =>
      (['lit', 'idle'] as const).flatMap((look) => {
        const ground = ({ palette }: UiTheme): string => palette.action[look === 'lit' ? 'selected' : 'hover'];
        const part = inSheet(`${kind}-${look}`);
        return [
          [`a ${look} ${kind} of the sheet`, { part, by: GROUND, is: ground }],
          [`a ${look} ${kind}'s ring`, { part, ...ringed, is: (theme: UiTheme) => navRing(theme, ground(theme)) }],
        ];
      }),
    ),
  ),
);

opens('section-nav-primary', { layout: 'rail', primary: { ...MENU, label: 'Create', icon: ICON } }, {
  // The first selected entry takes the keyboard's focus as the menu opens.
  'a selected entry': { part: inMenu('tile-lit'), by: GROUND, is: (theme) => washes(theme).selected },
  'the selected entry under a pointer': { part: inMenu('row-lit'), by: GROUND, state: 'hover', is: (theme) => washes(theme).selectedHover },
  'the selected entry, pressed': { part: inMenu('row-lit'), by: GROUND, state: 'active', is: (theme) => washes(theme).selectedHover },
  "the selected entry's ring": { part: inMenu('row-lit'), ...ringed, is: (theme) => createEntry(theme, true).ring },
  'an entry under a pointer': { part: inMenu('tile-idle'), by: GROUND, state: 'hover', is: (theme) => theme.palette.action.hover },
  'an entry, pressed': { part: inMenu('tile-idle'), by: GROUND, state: 'active', is: (theme) => theme.palette.action.hover },
  "an entry's ring": { part: inMenu('tile-idle'), ...ringed, is: (theme) => createEntry(theme, false).ring },
});
