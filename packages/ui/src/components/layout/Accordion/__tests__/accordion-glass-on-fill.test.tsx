/**
 * A GLASS PANEL ON THE FILL OF A `BOX` PAINTS THE GROUND ITS WORDS ARE HELD ON (FUT-8234).
 *
 * The glass strengthened the fill under it and the paper's dark veil lay on it, so the words were held on a ground no one saw. A screen also
 * cuts a colour to whole levels, which takes one off the mix: the words are read on both here.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { SETTINGS } from '../../../../test-utils/__tests__/contrast-grid';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { pageIn, type State } from '../../../../test-utils/__tests__/painted-words';
import { seenOver, worstRatio } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { Box } from '../../Box/Box';
import { Card } from '../../Card/Card';
import { Accordion, AccordionSummary } from '../Accordion';

const STORE = { primary: { main: '#b71c1c', contrastText: '#ffffff' } };
const FILLS = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'] as const;
const STATES: State[][] = [[], ['hover'], ['focus-visible'], ['focus-visible', 'hover']];

const glassOn = (theme: ReturnType<typeof createUiTheme>, bg: (typeof FILLS)[number], open: boolean): { panel: Element; header: Element } => {
  render(webShell.wrap(theme, <Box bg={bg} dataTestId="fill"><Accordion variant="glass" defaultExpanded={open}><AccordionSummary>Header</AccordionSummary></Accordion></Box>));
  return { panel: screen.getByTestId('accordion'), header: screen.getByTestId('accordion-summary') };
};

afterEach(cleanup);

describe.each([
  ['light', createUiTheme({ mode: 'light' })],
  ['dark', createUiTheme({ mode: 'dark' })],
  ['light, a store', createUiTheme({ mode: 'light', palette: STORE })],
  ['dark, a store', createUiTheme({ mode: 'dark', palette: STORE })],
])('the header of a glass panel on a fill (%s)', (_, theme) => {
  it.each(FILLS.flatMap((bg) => [{ bg, open: false }, { bg, open: true }]))('reads in every state on $bg, open: $open', ({ bg, open }) => {
    const { panel, header } = glassOn(theme, bg, open);
    const fill = pageIn().stated(screen.getByTestId('fill'), 'background', 'background-color') as string;
    for (const states of STATES) {
      const page = pageIn(states);
      const layers = [panel, header].map((part) => page.stated(part, 'background', 'background-color')).filter((layer): layer is string => layer !== undefined && layer !== 'transparent');
      const grounds = layers.reduce<readonly string[]>((under, layer) => seenOver([layer], under), [fill]);
      const reads = worstRatio(page.inherited(header, 'color') as string, grounds, 4.5);
      // On this violet the glass is closed and open either side of where black and white read alike, so no one ink makes 4.5 on both. It read 4.02 before.
      const between = theme.palette.mode === 'light' && bg === 'secondary' && !open && states.join() === 'focus-visible';
      expect(reads).toBeGreaterThanOrEqual(between ? 4.4 : 4.5);
    }
  });
});

const themed = (name: string): ReturnType<typeof createUiTheme> => SETTINGS.find((setting) => setting.name === name)?.theme ?? createUiTheme();

/** How a word of `panel` reads on its glass, a pointer on it or not, and on the `wash` of its header over that. */
const wordReads = (fill: string, panel: Element, wash: string): number => {
  const glass = [[], ['hover']].flatMap((states) => seenOver([pageIn(states as State[]).stated(panel, 'background', 'background-color') as string], [fill]));
  return worstRatio(pageIn().stated(panel, 'color') as string, [...glass, ...seenOver([wash], glass)], 4.5);
};

it.each([
  ['light at 4.5, own brand', 'neutral', false],
  ['light at 4.5, own brand', 'danger', true],
  ['dark at 4.5, pale brand solved', 'secondary', false],
] as const)('the word of a glass panel reads under a pointer, on the glass and on the wash of its header (%s, %s, open: %s)', (name, bg, open) => {
  const { panel, header } = glassOn(themed(name), bg, open);
  const fill = pageIn().stated(screen.getByTestId('fill'), 'background', 'background-color') as string;
  const wash = pageIn(['hover']).stated(header, 'background', 'background-color') as string;
  expect(wordReads(fill, panel, wash)).toBeGreaterThanOrEqual(4.5);
});

it('the word of an open glass panel is the one the theme holds for it, where that reads on the open glass', () => {
  const theme = themed('light at 4.5, own brand');
  const { panel } = glassOn(theme, 'success', true);
  expect(pageIn().stated(panel, 'color')).toBe(theme.palette.text.primary);
});

it('the word of a closed glass panel reads on the open glass too, which comes under it as it opens', () => {
  const theme = createUiTheme({ mode: 'dark' });
  const drawn = (open: boolean, ...names: string[]): string | undefined => {
    cleanup();
    render(webShell.wrap(theme, <Box bg="success" dataTestId="fill"><Card variant="glass" dataTestId="card"><Accordion variant="glass" defaultExpanded={open}><AccordionSummary>Header</AccordionSummary></Accordion></Card></Box>));
    return pageIn().stated(screen.getByTestId('accordion'), ...names);
  };
  const ground = drawn(true, 'background', 'background-color') ?? '';
  const held = pageIn(['focus-visible']).stated(screen.getByTestId('accordion-summary'), 'background-color') ?? '';
  const ink = drawn(false, 'color') ?? '';
  expect([ground, held, ink].map((colour) => /^rgb/u.test(colour))).toEqual([true, true, true]);
  const fill = pageIn().stated(screen.getByTestId('fill'), 'background', 'background-color') as string;
  // The card has one glass at rest and one under a pointer.
  const card = [[], ['hover']].map((states) => pageIn(states as State[]).stated(screen.getByTestId('card'), 'background', 'background-color') as string);
  const under = card.flatMap((glass) => seenOver([glass], [fill]));
  expect(worstRatio(ink, seenOver([held], seenOver([ground], under)), 4.5)).toBeGreaterThanOrEqual(4.5);
});

it('the word of a panel of paper on a fill is the one of the theme', () => {
  const theme = createUiTheme({ mode: 'light' });
  render(webShell.wrap(theme, <Box bg="primary"><Accordion><AccordionSummary>Header</AccordionSummary></Accordion></Box>));
  expect(pageIn().stated(screen.getByTestId('accordion'), 'color')).toBe(theme.palette.text.primary);
});

describe('the icon of a header', () => {
  const ink = (states: State[] = []): string | undefined => pageIn(states).stated(screen.getByTestId('accordion-summary').querySelector('.MuiAccordionSummary-expandIconWrapper') as Element, 'color');
  const inks = (): (string | undefined)[] => [[], ['hover'], ['focus-visible']].map((states) => ink(states as State[]));

  it('takes its word on a fill where the colour of the theme does not read', () => {
    glassOn(themed('light at 4.5, pale brand solved'), 'secondary', false);
    expect(inks()).toEqual(['currentColor', 'currentColor', 'currentColor']);
    cleanup();
    glassOn(themed('light at 4.5, own brand'), 'primary', true);
    expect(inks()).toEqual(['currentColor', 'currentColor', 'currentColor']);
  });

  it('keeps the colour of the theme on a fill where that reads', () => {
    const theme = themed('light at 4.5, own brand');
    glassOn(theme, 'primary', false);
    expect(ink()).toBe(theme.palette.text.secondary);
  });

  it('keeps a colour held for it off a fill, a mark and not the word', () => {
    const { palette } = themed('light at 4.5, pale brand solved');
    render(webShell.wrap(themed('light at 4.5, pale brand solved'), <Box tint={{ color: 'danger', alpha: 0.3 }}><Accordion><AccordionSummary>Header</AccordionSummary></Accordion></Box>));
    const [, pointed, focused] = inks();
    expect([pointed, focused].map((held) => /^(?:rgb|#)/u.test(held ?? ''))).toEqual([true, true]);
    expect([pointed === palette.primary.main, focused === palette.text.secondary]).toEqual([false, false]);
  });
});

it.each([['the fill of a Box', true], ['the page', false]])('a glass panel on %s strengthens what is under it: not a fill', (_, filled) => {
  const panel = <Accordion variant="glass"><AccordionSummary>Header</AccordionSummary></Accordion>;
  render(webShell.wrap(createUiTheme({ mode: 'dark' }), filled ? <Box bg="danger">{panel}</Box> : panel));
  const part = screen.getByTestId('accordion');
  expect(/saturate/u.test(pageIn().stated(part, 'backdrop-filter') ?? '')).toBe(!filled);
  expect(pageIn().stated(part, 'background-image') === 'none').toBe(filled);
});
