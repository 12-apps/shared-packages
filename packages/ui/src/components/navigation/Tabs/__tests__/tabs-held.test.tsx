/** The web `Tabs` under a press and under the keyboard's focus: MUI's ripple takes no label or close glyph under the theme's number (FUT-8234). */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { readsWhileHeld } from '../../../../test-utils/__tests__/held-paint';
import { pageIn, type State } from '../../../../test-utils/__tests__/painted-words';
import { inkOn } from '../../../../tokens/hold-contrast';
import { Tabs } from '../Tabs';
import type { TabItem, TabsVariant } from '../Tabs.base';
import { tabInk } from '../Tabs.inks';
import { tabStyles } from '../Tabs.styles';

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
const marks = (variant: TabsVariant, selected = false): string[] =>
  JSON.stringify(tabStyles(createTheme(), { variant, selected })).match(/"(?:outline|boxShadow)":"[^"]*currentColor"/gu) ?? [];

it('draws no side of a ring on an underlined tab, whose word starts and ends at its edges', () => {
  expect(marks('underline').length).toBeGreaterThan(0);
  expect(marks('underline').filter((mark) => /"outline"|inset 0 0 0/u.test(mark))).toEqual([]);
});

it.each(['default', 'pills', 'enclosed'] as const)('rings a %s tab, whose word has room at its sides', (variant) => {
  expect(marks(variant).filter((mark) => /"outline"/u.test(mark))).toHaveLength(1);
});

it('draws no ring of its own in a chosen pill, whose press is the one of a fill', () => {
  expect(marks('pills', true).filter((mark) => /"boxShadow"/u.test(mark))).toEqual([]);
  expect(marks('pills').filter((mark) => /"boxShadow"/u.test(mark))).toHaveLength(1);
});

it.each(VARIANTS)('draws the focus of a %s tab two pixels wide', (variant) => {
  expect(JSON.stringify(tabStyles(createTheme(), { variant, selected: false }))).toMatch(/"outline":"0\.125rem solid (?:currentColor|transparent)"/u);
});

it('draws the focus of an underlined tab over its word and under it', () => {
  expect(marks('underline')).toContain('"boxShadow":"inset 0 0.125rem 0 0 currentColor, inset 0 -0.125rem 0 0 currentColor"');
});

const PRESSED = VARIANTS.flatMap((variant) => [false, true].map((selected) => ({ variant, selected })));
it.each(PRESSED)('keeps under a press what the pointer shows ($variant, selected: $selected)', ({ variant, selected }) => {
  const theme = createTheme();
  render(<ThemeProvider theme={theme}>{strip(variant)}</ThemeProvider>);
  const tab = screen.getByRole('tab', { selected });
  const looks = (states: State[]): (string | undefined)[] => {
    const painted = pageIn(states);
    return [painted.stated(tab, 'color'), painted.stated(tab, 'background', 'background-color')];
  };
  const at = variant === 'default' ? 'rest' : 'hot';
  expect(looks(['hover', 'active', 'held'])).toEqual(looks(['hover']));
  expect(inkOn(looks(['hover'])[0] ?? '', '#ffffff')).toBe(inkOn(tabInk(theme, { variant, selected })[at], '#ffffff'));
});

it.each(['default', 'enclosed'] as const)("leaves a chosen %s tab that is off in MUI's own ink", (variant) => {
  const theme = createTheme();
  render(
    <ThemeProvider theme={theme}>
      <Tabs closeTabLabel="Close" items={[{ id: 'a', label: 'Picked', content: '', disabled: true }]} value="a" variant={variant} onChange={() => undefined} />
    </ThemeProvider>,
  );
  expect(pageIn().stated(screen.getByRole('tab'), 'color')).toBe(theme.palette.text.disabled);
});

it.each(['default', 'enclosed'] as const)('writes the chosen label of a %s strip in the colour it was given', (variant) => {
  const theme = createTheme();
  render(
    <ThemeProvider theme={theme}>
      <Tabs closeTabLabel="Close" items={[{ id: 'a', label: 'Picked', content: '' }]} value="a" variant={variant} color="secondary" onChange={() => undefined} />
    </ThemeProvider>,
  );
  const inkOf = (color: 'primary' | 'secondary'): string => tabInk(theme, { variant, selected: true }, color).rest;
  expect(inkOf('secondary')).not.toBe(inkOf('primary'));
  expect(pageIn().stated(screen.getByRole('tab'), 'color')).toBe(inkOf('secondary'));
});
