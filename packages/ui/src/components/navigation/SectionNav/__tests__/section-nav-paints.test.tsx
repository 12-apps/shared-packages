/** The web `SectionNav`'s bar, rail and raised button: each ground, line and ring is the theme's, on the part that wears it (FUT-8241). */
import { useTheme } from '@mui/material/styles/index.js';

import { primaryWith } from './section-nav-ink.cases';
import { ICON, MENU, navWith } from './section-nav-menus.cases';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { BORDER, GROUND, type Inside, OUTLINE, SHADOW, wearsItsPaints, type Worn } from '../../../../test-utils/__tests__/worn-paint';
import type { UiTheme } from '../../../../tokens/theme';
import { litPill, navRing, quietPill, raisedPaint } from '../SectionNav.paint';
import { RaisedActionButton } from '../SectionNav.primary';
import type { SectionNavDestination } from '../SectionNav.types';

const act = (): void => undefined;
/** The theme is heard INSIDE the nav: on a coloured Box the nav is the page again. */
const places = (at: React.ReactNode): SectionNavDestination[] => [
  { id: 'lit', label: 'Lit', icon: ICON, active: true, onSelect: act, quietBadge: 4 },
  { id: 'idle', label: 'Idle', icon: ICON, onSelect: act },
  { id: 'heard', label: 'Heard', icon: at, onSelect: act },
];
const edge = (theme: UiTheme): string | string[] => raisedPaint(theme).edge ?? [];
const fill = (theme: UiTheme): string => theme.palette.primary.main;
const hover = (theme: UiTheme): string => theme.palette.action.hover;
const selected = (theme: UiTheme): string => theme.palette.action.selected;
const focused = { by: OUTLINE, state: 'focus-visible', mark: true } as const;

const inBar = (part: string, worn: Omit<Worn, 'on' | 'inside' | 'part'>): Worn => ({ on: 'bar', inside: 'in bar', part, ...worn });
const inRail = (part: string, worn: Omit<Worn, 'on' | 'inside' | 'part'>): Worn => ({ on: 'rail', inside: 'in rail', part, ...worn });
const id = (name: string): string => `[data-testid="section-nav-${name}"]`;

wearsItsPaints(webShell, useTheme, {
  draws: (At: Inside) => ({
    bar: navWith({ layout: 'bar', destinations: places(<At as="in bar" />), primary: primaryWith(ICON) }),
    rail: navWith({ layout: 'rail', destinations: places(<At as="in rail" />), primary: { ...MENU, label: 'Create' }, back: { label: 'Back', href: '/' } }),
    alone: <RaisedActionButton label="Alone" icon={ICON} onClick={act} />,
    off: <RaisedActionButton label="Off" icon={ICON} disabled onClick={act} />,
  }),
  wears: {
    "the lit slot's pill": inBar(`${id('dest-lit')} [data-slot-pill]`, { by: GROUND, is: (theme) => litPill(theme).ground }),
    "a slot's ring": inBar(id('dest-idle'), { ...focused, is: (theme) => navRing(theme) }),
    "the lit slot's ring": inBar(id('dest-lit'), { ...focused, is: (theme) => navRing(theme) }),
    'the raised button': inBar(id('primary'), { by: GROUND, is: fill }),
    "the raised button's line": inBar(id('primary'), { by: BORDER, is: edge }),
    "the raised button's ring": inBar(id('primary'), { ...focused, is: (theme) => raisedPaint(theme).ring }),
    "the quiet count's pill": inBar(id('dest-lit-badge-quiet'), { by: GROUND, is: (theme) => quietPill(theme).ground }),
    "the gap round the quiet count's pill": inBar(id('dest-lit-badge-quiet'), { by: SHADOW, is: (theme) => theme.palette.background.paper }),
    'the button alone': { on: 'alone', part: 'button', by: GROUND, is: fill },
    "the button alone's line": { on: 'alone', part: 'button', by: BORDER, is: edge },
    "the button alone's ring": { on: 'alone', part: 'button', ...focused, is: (theme) => raisedPaint(theme).ring },
    'no line round a button that is off': { on: 'off', part: 'button', by: BORDER, is: () => [] },
    'the row of the present place': inRail(id('dest-lit'), { by: GROUND, is: selected }),
    'the row of the present place, under a pointer': inRail(id('dest-lit'), { by: GROUND, state: 'hover', is: selected }),
    'a row under a pointer': inRail(id('dest-idle'), { by: GROUND, state: 'hover', is: hover }),
    "a row's ring": inRail(id('dest-idle'), { ...focused, is: (theme) => navRing(theme, hover(theme)) }),
    "the present row's ring": inRail(id('dest-lit'), { ...focused, is: (theme) => navRing(theme, selected(theme)) }),
    'the way back under a pointer': inRail(id('back'), { by: GROUND, state: 'hover', is: hover }),
    "the way back's ring": inRail(id('back'), { ...focused, is: (theme) => navRing(theme, hover(theme)) }),
    'the create button': inRail(id('primary'), { by: GROUND, is: fill }),
    'the create button under a pointer': inRail(id('primary'), { by: GROUND, state: 'hover', is: (theme) => raisedPaint(theme).hover }),
    // The press is a ripple under the word, over the pointer's fill.
    'the create button, pressed': inRail(id('primary'), { by: GROUND, state: 'active', is: (theme) => raisedPaint(theme).hover }),
    "the create button's ring": inRail(id('primary'), { ...focused, is: (theme) => navRing(theme) }),
  },
});
