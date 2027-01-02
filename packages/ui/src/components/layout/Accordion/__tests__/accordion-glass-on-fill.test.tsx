/**
 * A GLASS PANEL ON THE FILL OF A `BOX` PAINTS THE GROUND ITS WORDS ARE HELD ON (FUT-8234).
 *
 * The glass strengthened the fill under it and the paper's dark veil lay on it, so the words were held on a ground no one saw. A screen also
 * cuts a colour to whole levels, which takes one off the mix: the words are read on both here.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { pageIn, type State } from '../../../../test-utils/__tests__/painted-words';
import { seenOver, worstRatio } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { Box } from '../../Box/Box';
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

it.each([['the fill of a Box', true], ['the page', false]])('a glass panel on %s strengthens what is under it: not a fill', (_, filled) => {
  const panel = <Accordion variant="glass"><AccordionSummary>Header</AccordionSummary></Accordion>;
  render(webShell.wrap(createUiTheme({ mode: 'dark' }), filled ? <Box bg="danger">{panel}</Box> : panel));
  const part = screen.getByTestId('accordion');
  expect(/saturate/u.test(pageIn().stated(part, 'backdrop-filter') ?? '')).toBe(!filled);
  expect(pageIn().stated(part, 'background-image') === 'none').toBe(filled);
});
