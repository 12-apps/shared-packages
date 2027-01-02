/** The web `Tabs` under a press and under the keyboard's focus: MUI's ripple takes no label or close glyph under the theme's number (FUT-8234). */
import { createTheme } from '@mui/material/styles/index.js';
import { expect, it } from 'vitest';

import { readsWhileHeld } from '../../../../test-utils/__tests__/held-paint';
import { Tabs } from '../Tabs';
import type { TabItem, TabsVariant } from '../Tabs.base';
import { tabGround, tabInk } from '../Tabs.inks';
import { tabsRootStyles } from '../Tabs.styles';

const VARIANTS = ['default', 'pills', 'underline', 'enclosed'] as const;
const ITEMS: TabItem[] = [
  { id: 'a', label: 'Picked', content: '', closable: true },
  { id: 'b', label: 'Idle', content: '', closable: true },
];
const strip = (variant: TabsVariant): React.ReactElement => (
  <Tabs closeTabLabel="Close" items={ITEMS} value="a" variant={variant} onChange={() => undefined} onTabClose={() => undefined} />
);

readsWhileHeld(Object.fromEntries(VARIANTS.map((variant) => [variant, strip(variant)])));

/** Each mark of a held or focused tab as its sheet writes it: an `outline`, or a shadow inside the edge. */
const marks = (customVariant: TabsVariant): string[] =>
  JSON.stringify(tabsRootStyles({ theme: createTheme(), customVariant })).match(/"(?:outline|boxShadow)":"[^"]*currentColor"/gu) ?? [];

it('draws no side of a ring on an underlined tab, whose word starts and ends at its edges', () => {
  expect(marks('underline').length).toBeGreaterThan(0);
  expect(marks('underline').filter((mark) => /"outline"|inset 0 0 0/u.test(mark))).toEqual([]);
});

it.each(['default', 'pills', 'enclosed'] as const)('rings a %s tab, whose word has room at its sides', (variant) => {
  expect(marks(variant).filter((mark) => /"outline"/u.test(mark))).toHaveLength(1);
});

it.each(VARIANTS)('draws the focus of a %s tab two pixels wide', (variant) => {
  expect(JSON.stringify(tabsRootStyles({ theme: createTheme(), customVariant: variant }))).toMatch(/"outline":"0\.125rem solid (?:currentColor|transparent)"/u);
});

it('draws the focus of an underlined tab over its word and under it', () => {
  expect(marks('underline')).toContain('"boxShadow":"inset 0 0.125rem 0 0 currentColor, inset 0 -0.125rem 0 0 currentColor"');
});

const PRESSED = VARIANTS.flatMap((variant) => [false, true].map((selected) => ({ variant, selected }))).filter(({ variant, selected }) => !(variant === 'pills' && selected));
it.each(PRESSED)('keeps under a press what the pointer shows ($variant, selected: $selected)', ({ variant, selected }) => {
  const theme = createTheme();
  const at = variant === 'default' ? 'rest' : 'hot';
  const [, rules] = Object.entries(tabsRootStyles({ theme, customVariant: variant })).find(([name]) => name.startsWith(selected ? '& .MuiTab-root.Mui-selected' : '& .MuiTab-root:not(.Mui-selected)')) ?? [];
  const press = { backgroundColor: tabGround(theme, { variant, selected })[at], color: tabInk(theme, { variant, selected })[selected ? 'rest' : at] };
  expect(JSON.stringify(rules)).toContain(`:hover":${JSON.stringify(press)}`);
});
