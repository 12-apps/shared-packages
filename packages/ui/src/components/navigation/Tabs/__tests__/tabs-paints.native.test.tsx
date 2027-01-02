/** The native `Tabs`: each line, ring, glow, ground and wash is the theme's, on the part that wears it (FUT-8234). */
import { idleEnclosedReads } from './tabs-ink.cases';
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { BORDER, GROUND, SHADOW, wearsItsPaints } from '../../../../test-utils/__tests__/worn-paint';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import { markHere, wordHere } from '../../../../tokens/words-on-fill';
import type { TabItem, TabsVariant } from '../Tabs.base';
import { indicatorPaint, selectedPill, stripLine, tabRule } from '../Tabs.inks';
import { Tabs } from '../Tabs.native';

/** A colour a caller may state for the bar. */
const STATED = '#8a2be2';
const ITEMS: TabItem[] = [
  { id: 'a', label: 'Picked', content: 'Body', closable: true },
  { id: 'b', label: 'Idle', content: '', closable: true },
];
const IDLE = '[role="tab"][aria-selected="false"]';
const PICKED = '[role="tab"][aria-selected="true"]';

const strip = (variant: TabsVariant, props: Partial<React.ComponentProps<typeof Tabs>> = {}): React.ReactElement => (
  <Tabs closeTabLabel="Close" items={ITEMS} value="a" variant={variant} onChange={() => undefined} onTabClose={() => undefined} {...props} />
);
const bar = (drawn: Element | null): Element | null | undefined => drawn?.querySelector(PICKED)?.lastElementChild;

wearsItsPaints(nativeShell, useUiTheme, {
  draws: () => ({
    default: strip('default', { showDividers: true }),
    pills: strip('pills'),
    underline: strip('underline'),
    enclosed: strip('enclosed'),
    stated: strip('default', { indicatorColor: STATED }),
    loading: strip('default', { loading: true }),
  }),
  wears: {
    'the bar under the selected tab': { on: 'default', part: bar, by: GROUND, is: (theme) => indicatorPaint(theme).from, mark: true },
    'the bar of an underline strip': { on: 'underline', part: bar, by: GROUND, is: (theme) => indicatorPaint(theme).from, mark: true },
    'the bar in a colour the caller stated': { on: 'stated', part: bar, by: GROUND, is: (theme) => indicatorPaint(theme, STATED).from, mark: true },
    'the rule between two tabs': { on: 'default', part: PICKED, by: ['border-right-color'], is: tabRule },
    'the line under a ruled strip': { on: 'default', part: '[data-testid="tabs"] > :nth-child(2)', by: GROUND, is: stripLine },
    "the selected pill's glow": { on: 'pills', part: PICKED, by: SHADOW, is: (theme) => selectedPill(theme).glow },
    'the line under an enclosed strip': { on: 'enclosed', part: '[role="tablist"] > *', by: ['border-bottom-color'], is: stripLine },
    'the line round an enclosed tab': { on: 'enclosed', part: IDLE, by: BORDER, is: stripLine },
    "a panel's words": { on: 'default', part: '[role="tabpanel"] *', by: ['color'], is: (theme) => wordHere(theme, 'primary') },
    "a panel's spinner": { on: 'loading', part: '[role="progressbar"] circle:last-child', by: ['stroke'], is: (theme) => markHere(theme, theme.palette.primary), mark: true },
  },
});

idleEnclosedReads(nativeShell, Tabs);
