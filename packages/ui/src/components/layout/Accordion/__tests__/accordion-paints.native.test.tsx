/** The native `Accordion`: each line, ring, glow, ground and wash is the theme's, on the part that wears it (FUT-8234). */
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { BORDER, GROUND, type Inside, OUTLINE, SHADOW, wearsItsPaints } from '../../../../test-utils/__tests__/worn-paint';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../../tokens/theme';
import type { AccordionVariant } from '../Accordion.base';
import { Accordion, AccordionActions, AccordionDetails, AccordionSummary } from '../Accordion.native';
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
const PANEL = '[data-testid="accordion"]';
const HEADER = '[data-testid="accordion-summary"]';

wearsItsPaints(nativeShell, useUiTheme, {
  draws: (At) => Object.fromEntries((['default', 'glass', 'bordered', 'separated'] as const).flatMap((variant) => [panel(At, variant, true), panel(At, variant, false)])),
  wears: {
    "the glass panel's ground": { on: 'glass, closed', part: PANEL, by: GROUND, is: (theme) => panelPaint(theme).glass.rest.ground },
    "the glass panel's line": { on: 'glass, closed', part: PANEL, by: BORDER, is: (theme) => panelPaint(theme).glass.rest.line },
    "the open glass panel's ground": { on: 'glass, open', part: PANEL, by: GROUND, is: (theme) => panelPaint(theme).glass.expanded.ground },
    "the open glass panel's line": { on: 'glass, open', part: PANEL, by: BORDER, is: (theme) => panelPaint(theme).glass.expanded.line },
    "the glass panel's ground, pressed": { on: 'glass, closed', part: PANEL, by: GROUND, state: 'active', is: (theme) => panelPaint(theme).glass.hover.ground },
    "the glass panel's line, pressed": { on: 'glass, closed', part: PANEL, by: BORDER, state: 'active', is: (theme) => panelPaint(theme).glass.hover.line },
    "the glass panel's shadow, pressed": { on: 'glass, closed', part: PANEL, by: SHADOW, state: 'active', is: (theme) => panelPaint(theme).glass.shadow },
    "the bordered panel's line": { on: 'bordered, closed', part: PANEL, by: BORDER, is: (theme) => panelPaint(theme).bordered.line },
    "the open bordered panel's line": { on: 'bordered, open', part: PANEL, by: BORDER, is: (theme) => panelPaint(theme).bordered.marked, mark: true },
    "the bordered panel's line, pressed": { on: 'bordered, closed', part: PANEL, by: BORDER, state: 'active', is: (theme) => panelPaint(theme).bordered.marked, mark: true },
    "the bordered panel's halo, pressed": { on: 'bordered, closed', part: PANEL, by: SHADOW, state: 'active', is: (theme) => panelPaint(theme).bordered.ring },
    'the plain panel, pressed': { on: 'default, closed', part: PANEL, by: GROUND, state: 'active', is: (theme) => panelPaint(theme).hovered(false) },
    'the header, pressed': { on: 'default, closed', inside: 'in default, closed', part: HEADER, by: GROUND, state: 'active', is: (theme) => headerPaint(theme).hover.ground },
    'the header under the focus': { on: 'default, closed', inside: 'in default, closed', part: HEADER, by: GROUND, state: 'focus-visible', is: (theme) => headerPaint(theme).focus.ground },
    "the header's ring": { on: 'default, closed', inside: 'in default, closed', part: HEADER, by: OUTLINE, state: 'focus-visible', is: (theme) => headerPaint(theme).focus.ring, mark: true },
    'the line over the details': { on: 'default, open', inside: 'in default, open', part: '[data-testid="accordion-details"]', by: RULE, is: ruleInk },
    'the line over the actions': { on: 'default, open', inside: 'in default, open', part: '[data-testid="accordion-actions"]', by: RULE, is: ruleInk },
    "the actions' ground": { on: 'default, open', inside: 'in default, open', part: '[data-testid="accordion-actions"]', by: GROUND, is: (theme) => actionsPaint(theme).ground },
    ...Object.fromEntries((['default', 'bordered', 'separated'] as const).map((variant) => [`the ${variant} panel's ground`, { on: `${variant}, closed`, part: PANEL, by: GROUND, is: (theme: UiTheme) => theme.palette.background.paper }])),
  },
});
