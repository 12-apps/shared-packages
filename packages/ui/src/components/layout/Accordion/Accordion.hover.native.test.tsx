/** A NATIVE `default` PANEL BEING PRESSED KEEPS ITS PAPER ON A FILL (FUT-9516): the wash is laid over it, or the fill shows through and no word in the panel reads. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import type { UiTheme } from '../../../tokens/theme';
import { Button } from '../../form/Button/index.native';
import { Box } from '../Box/index.native';
import { Card } from '../Card/index.native';
import { BUTTONS, CELLS, darkBrand, type Fill, groundsOf, type Look, MODES, themeOf, tooFaint, tooFaintIcon } from './Accordion.hover.cases';
import { ACCORDION_HOVER_ALPHA } from './Accordion.metrics';
import { Accordion, AccordionDetails, AccordionSummary } from './index.native';

afterEach(cleanup);

const PANEL = (
  <Accordion defaultExpanded>
    <AccordionSummary>Title</AccordionSummary>
    <AccordionDetails>{BUTTONS.map(({ id, ...props }) => <Button key={id} {...props} dataTestId={id}>Save</Button>)}</AccordionDetails>
  </Accordion>
);

const FILLED: Record<Fill, React.ReactElement> = {
  'primary Box': <Box bg="primary">{PANEL}</Box>,
  'gradient Card': <Card variant="gradient">{PANEL}</Card>,
};

const ground = (): string => getComputedStyle(screen.getByTestId('accordion')).backgroundColor;

/** What the panel is painted in while its header is pressed. */
const pressed = async (theme: UiTheme, inside: React.ReactElement): Promise<string> => {
  render(<UiProvider theme={theme}>{inside}</UiProvider>);
  const rest = ground();
  fireEvent.mouseDown(screen.getByRole('button', { name: 'Title' }));
  await waitFor(() => expect(ground()).not.toBe(rest));
  return ground();
};
/** The header's icon, as it is drawn now. */
const icon = (): string => {
  const drawn = screen.getByTestId('accordion-icon').querySelector('svg') as Element;
  return drawn.getAttribute('color') ?? drawn.getAttribute('fill') ?? getComputedStyle(drawn).color;
};
const looks = (): Record<string, Look> => Object.fromEntries(BUTTONS.map(({ id }) => [id, { ink: getComputedStyle(within(screen.getByTestId(id)).getByText('Save')).color, fills: [] }]));

describe('a native default Accordion being pressed', () => {
  it.each(CELLS)('keeps every label readable in a $fill, $mode', async ({ mode, fill }) => {
    const theme = themeOf(mode);
    const panel = await pressed(theme, FILLED[fill]);
    // A native gradient Card paints its first stop flat.
    expect(tooFaint(looks(), panel, groundsOf(fill, theme).slice(0, 1))).toEqual([]);
  });

  it.each(CELLS)('keeps the icon of its header at the number for a mark in a $fill, $mode', async ({ mode, fill }) => {
    const theme = darkBrand(mode);
    const panel = await pressed(theme, FILLED[fill]);
    expect([...tooFaintIcon(icon(), panel), ...tooFaintIcon(icon(), theme.palette.background.paper)]).toEqual([]);
  });

  it.each(MODES)('is the wash alone on the page: %s', async (mode) => {
    const theme = themeOf(mode);
    expect(await pressed(theme, PANEL)).toBe(alpha(theme.palette.action.hover, ACCORDION_HOVER_ALPHA));
  });
});
