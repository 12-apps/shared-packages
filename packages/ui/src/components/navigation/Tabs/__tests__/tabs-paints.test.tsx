/** The web `Tabs`: each line, ring, glow, ground and wash is the theme's, on the part that wears it (FUT-8234). */
import { idleEnclosedReads } from './tabs-ink.cases';
import { useTheme } from '@mui/material/styles/index.js';

import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { BORDER, GROUND, OUTLINE, SHADOW, wearsItsPaints } from '../../../../test-utils/__tests__/worn-paint';
import { markHere } from '../../../../tokens/words-on-fill';
import { Tabs } from '../Tabs';
import type { TabItem, TabsVariant } from '../Tabs.base';
import { withWord } from '../../quiet-and-lit';
import { closeRing, indicatorPaint, selectedPill, stripLine, tabGround, tabInk, tabRule, type TabUnder } from '../Tabs.inks';

/** A colour a caller may state for the bar. */
const STATED = '#8a2be2';
const ITEMS: TabItem[] = [
  { id: 'a', label: 'Picked', content: 'Body', closable: true },
  { id: 'b', label: 'Idle', content: '', closable: true },
];
const PLAIN: TabUnder = { variant: 'default', selected: false, hot: false };
const IDLE = '[role="tab"][aria-selected="false"]';
const PICKED = '[role="tab"][aria-selected="true"]';

const strip = (variant: TabsVariant, props: Partial<React.ComponentProps<typeof Tabs>> = {}): React.ReactElement => (
  <Tabs closeTabLabel="Close" items={ITEMS} value="a" variant={variant} onChange={() => undefined} onTabClose={() => undefined} {...props} />
);

/** The ring as it is held, or the tab's word where the theme's own ink does not read on the fill around. */
const plainRing = (theme: Parameters<typeof closeRing>[0] & Parameters<typeof withWord>[0]): string => {
  const held = closeRing(theme, PLAIN);
  return withWord(theme, theme.palette.text.primary, held) === held ? held : tabInk(theme, PLAIN).rest;
};

wearsItsPaints(webShell, useTheme, {
  draws: () => ({
    default: strip('default', { showDividers: true }),
    pills: strip('pills'),
    underline: strip('underline'),
    enclosed: strip('enclosed'),
    stated: strip('default', { indicatorColor: STATED }),
    sticky: strip('default', { sticky: true }),
    loading: strip('default', { loading: true }),
  }),
  wears: {
    'the bar under the selected tab': { on: 'default', part: '.MuiTabs-indicator', by: GROUND, is: (theme) => [indicatorPaint(theme).from, indicatorPaint(theme).to], mark: true },
    'the bar of an underline strip': { on: 'underline', part: '.MuiTabs-indicator', by: GROUND, is: (theme) => indicatorPaint(theme).from, mark: true },
    'the bar in a colour the caller stated': { on: 'stated', part: '.MuiTabs-indicator', by: ['background'], is: (theme) => indicatorPaint(theme, STATED).from, mark: true },
    'the rule between two tabs': { on: 'default', part: PICKED, by: ['border-right', 'border-right-color'], is: tabRule },
    "a pill's wash under a pointer": { on: 'pills', part: IDLE, by: GROUND, state: 'hover', is: (theme) => tabGround(theme, { variant: 'pills', selected: false }).hot },
    'the selected pill under a pointer': { on: 'pills', part: PICKED, by: GROUND, state: 'hover', is: (theme) => selectedPill(theme).hover },
    "the selected pill's glow": { on: 'pills', part: PICKED, by: SHADOW, is: (theme) => selectedPill(theme).glow },
    'the line under an enclosed strip': { on: 'enclosed', part: '.MuiTabs-flexContainer', by: ['border-bottom', 'border-bottom-color'], is: stripLine },
    'the line round an enclosed tab': { on: 'enclosed', part: IDLE, by: BORDER, is: stripLine },
    'the line round the selected enclosed tab': { on: 'enclosed', part: PICKED, by: BORDER, is: stripLine },
    'the selected enclosed tab, open below': { on: 'enclosed', part: PICKED, by: ['border-bottom-color'], is: (theme) => theme.palette.background.paper },
    'an enclosed tab under a pointer': { on: 'enclosed', part: IDLE, by: GROUND, state: 'hover', is: (theme) => tabGround(theme, { variant: 'enclosed', selected: false }).hot },
    "the close button's ring": { on: 'default', part: `${IDLE} [role="button"]`, by: OUTLINE, state: 'focus-visible', is: plainRing, mark: true },
    "the close button's ring on the selected pill": { on: 'pills', part: `${PICKED} [role="button"]`, by: OUTLINE, state: 'focus-visible', is: (theme) => closeRing(theme, { variant: 'pills', selected: true, hot: false }), mark: true },
    'the ground of a strip that stays in view': { on: 'sticky', part: '[data-testid="tabs-list"]', by: GROUND, is: (theme) => theme.palette.background.default },
    'the line of a strip that stays in view': { on: 'sticky', part: '[data-testid="tabs-list"]', by: BORDER, is: (theme) => theme.palette.divider },
    "a panel's spinner": { on: 'loading', part: '.MuiCircularProgress-root', by: ['color'], is: (theme) => markHere(theme, theme.palette.primary), mark: true },
  },
});

idleEnclosedReads(webShell, Tabs);
