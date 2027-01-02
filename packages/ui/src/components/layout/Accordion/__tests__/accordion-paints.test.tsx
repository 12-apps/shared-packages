/** The web `Accordion`: each line, ring, glow, ground and wash is the theme's, on the part that wears it (FUT-8234). */
import { useTheme } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SETTINGS } from '../../../../test-utils/__tests__/contrast-grid';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { pageIn, type State } from '../../../../test-utils/__tests__/painted-words';
import { BORDER, GROUND, type Inside, OUTLINE, SHADOW, wearsItsPaints } from '../../../../test-utils/__tests__/worn-paint';
import type { UiTheme } from '../../../../tokens/theme';
import { Box } from '../../Box/Box';
import { Accordion, AccordionActions, AccordionDetails, AccordionSummary } from '../Accordion';
import type { AccordionVariant } from '../Accordion.base';
import { actionsPaint, headerPaint, panelPaint, ruleInk } from '../Accordion.paint';

/** A panel, closed or open, that says what theme its header stands on. */
const panel = (At: Inside, variant: AccordionVariant, defaultExpanded: boolean): [string, React.ReactElement] => {
  const name = `${variant}, ${defaultExpanded ? 'open' : 'closed'}`;
  return [name, (
    <Accordion variant={variant} defaultExpanded={defaultExpanded}>
      <AccordionSummary>Header</AccordionSummary>
      <AccordionDetails>Body</AccordionDetails>
      <AccordionActions>Foot</AccordionActions>
      <At as={`in ${name}`} />
    </Accordion>
  )];
};
const RULE = ['border-top', 'border-top-color'];
const FILL = ['background', 'background-color'];
const PANEL = '[data-testid="accordion"]';
const HEADER = '[data-testid="accordion-summary"]';

wearsItsPaints(webShell, useTheme, {
  draws: (At) => Object.fromEntries((['default', 'glass', 'bordered', 'separated'] as const).flatMap((variant) => [panel(At, variant, true), panel(At, variant, false)])),
  wears: {
    "the glass panel's ground": { on: 'glass, closed', part: PANEL, by: FILL, is: (theme) => panelPaint(theme).glass.rest.ground },
    "the glass panel's line": { on: 'glass, closed', part: PANEL, by: BORDER, is: (theme) => panelPaint(theme).glass.rest.line },
    "the open glass panel's ground": { on: 'glass, open', part: PANEL, by: FILL, is: (theme) => panelPaint(theme).glass.expanded.ground },
    "the open glass panel's line": { on: 'glass, open', part: PANEL, by: BORDER, is: (theme) => panelPaint(theme).glass.expanded.line },
    "the glass panel's ground, under a pointer": { on: 'glass, closed', part: PANEL, by: FILL, state: 'hover', is: (theme) => panelPaint(theme).glass.hover.ground },
    "the glass panel's line, under a pointer": { on: 'glass, closed', part: PANEL, by: BORDER, state: 'hover', is: (theme) => panelPaint(theme).glass.hover.line },
    "the glass panel's shadow, under a pointer": { on: 'glass, closed', part: PANEL, by: SHADOW, state: 'hover', is: (theme) => panelPaint(theme).glass.shadow },
    "the bordered panel's line": { on: 'bordered, closed', part: PANEL, by: BORDER, is: (theme) => panelPaint(theme).bordered.line },
    "the open bordered panel's line": { on: 'bordered, open', part: PANEL, by: BORDER, is: (theme) => panelPaint(theme).bordered.marked },
    "the bordered panel's line, under a pointer": { on: 'bordered, closed', part: PANEL, by: BORDER, state: 'hover', is: (theme) => panelPaint(theme).bordered.marked },
    "the bordered panel's halo, under a pointer": { on: 'bordered, closed', part: PANEL, by: SHADOW, state: 'hover', is: (theme) => panelPaint(theme).bordered.ring },
    'the plain panel, under a pointer': { on: 'default, closed', part: PANEL, by: FILL, state: 'hover', is: (theme) => panelPaint(theme).hovered(false) },
    'the header, under a pointer': { on: 'default, closed', inside: 'in default, closed', part: HEADER, by: GROUND, state: 'hover', is: (theme) => headerPaint(theme).hover.ground },
    'the header under the focus': { on: 'default, closed', inside: 'in default, closed', part: HEADER, by: GROUND, state: 'focus-visible', is: (theme) => headerPaint(theme).focus.ground },
    "the header's ring": { on: 'default, closed', inside: 'in default, closed', part: HEADER, by: OUTLINE, state: 'focus-visible', is: (theme) => headerPaint(theme).focus.ring, mark: true },
    'the line over the details': { on: 'default, open', inside: 'in default, open', part: '[data-testid="accordion-details"]', by: RULE, is: ruleInk },
    'the line over the actions': { on: 'default, open', inside: 'in default, open', part: '[data-testid="accordion-actions"]', by: RULE, is: ruleInk },
    "the actions' ground": { on: 'default, open', inside: 'in default, open', part: '[data-testid="accordion-actions"]', by: GROUND, is: (theme) => actionsPaint(theme).ground },
  },
});

describe("a header's icon, which a contrast floor cannot tell from another that reads", () => {
  type Icon = (paint: ReturnType<typeof headerPaint>) => string;
  const ICON = '.MuiAccordionSummary-expandIconWrapper';

  /** The icon's ink in `states`, in each setting on the page and on a strong tint (where the focus asks for a grey of its own), and the one the paint states for it. */
  const inks = (open: boolean, states: State[], is: Icon): { worn: (string | undefined)[]; asked: string[] } => {
    const read = SETTINGS.flatMap(({ theme }) => [false, true].map((tinted) => {
      const heard: UiTheme[] = [];
      const At: Inside = () => {
        heard.push(useTheme() as UiTheme);
        return null;
      };
      cleanup();
      const [, drawn] = panel(At, 'default', open);
      render(webShell.wrap(theme, tinted ? <Box tint={{ color: 'danger', alpha: 0.4 }}>{drawn}</Box> : drawn));
      const icon = screen.getByTestId('accordion-summary').querySelector(ICON) as Element;
      return { worn: pageIn(states).stated(icon, 'color'), asked: is(headerPaint(heard.at(-1) ?? theme)) };
    }));
    return { worn: read.map(({ worn }) => worn), asked: read.map(({ asked }) => asked) };
  };

  it.each<[string, boolean, State[], Icon, Icon]>([
    ['closed, under the focus alone: the grey', false, ['focus-visible'], ({ focus }) => focus.icon, ({ icon }) => icon],
    ['closed, under the focus and a pointer: marked', false, ['focus-visible', 'hover'], ({ focus }) => focus.marked, ({ focus }) => focus.icon],
    ['open, under the focus: marked', true, ['focus-visible'], ({ focus }) => focus.marked, ({ focus }) => focus.icon],
  ])('%s', (_, open, states, is, other) => {
    const { worn, asked } = inks(open, states, is);
    expect(worn).toEqual(asked);
    expect(asked).not.toEqual(inks(open, states, other).asked);
  });
});
