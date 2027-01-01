/** A WEB `default` PANEL UNDER A POINTER KEEPS ITS PAPER ON A FILL (FUT-9516): the wash is laid over it, or the fill shows through and no word in the panel reads. */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { alpha } from '../../../tokens/color';
import type { UiTheme } from '../../../tokens/theme';
import { ForgetsItsRules, isBare, isHovered, isOff, paintedLook, written } from '../../form/Button/__tests__/button-css';
import { Button } from '../../form/Button';
import { Box } from '../Box';
import { Card } from '../Card';
import { emittedCss } from '../SettingCard/__tests__/emitted-css';
import { BUTTONS, CELLS, type Fill, groundsOf, type Look, MODES, themeOf, tooFaint, tooFaintIcon } from './Accordion.hover.cases';
import { ACCORDION_HOVER_ALPHA } from './Accordion.metrics';
import { Accordion, AccordionDetails, AccordionSummary } from './index';

afterEach(cleanup);

const panel = (disabled = false): React.ReactElement => (
  <Accordion disabled={disabled} defaultExpanded>
    <AccordionSummary>Title</AccordionSummary>
    <AccordionDetails>{BUTTONS.map(({ id, ...props }) => <Button key={id} {...props} dataTestId={id}>Save</Button>)}</AccordionDetails>
  </Accordion>
);

const FILLED: Record<Fill, (inside: React.ReactElement) => React.ReactElement> = {
  'primary Box': (inside) => <Box bg="primary">{inside}</Box>,
  'gradient Card': (inside) => <Card variant="gradient">{inside}</Card>,
};

const draw = (theme: UiTheme, inside: React.ReactElement): void => {
  render(<ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}><ForgetsItsRules />{inside}</ThemeProvider>);
};

/** What the panel is painted in under a pointer. */
const hovered = (): string => written(emittedCss(screen.getByTestId('accordion')), 'background-color', isHovered) ?? '';
/** The header's icon under a pointer, and while the panel is open and nothing points at it. */
const icons = (): { hovered: string; open: string } => {
  const [, hoveredInk = ''] = /:hover [^{]*expandIconWrapper\{[^}]*?color:([^;}]+)/.exec(emittedCss(screen.getByTestId('accordion-summary'))) ?? [];
  return { hovered: hoveredInk, open: getComputedStyle(screen.getByTestId('accordion-icon').parentElement as Element).color };
};
const looks = (): Record<string, Look> => Object.fromEntries(BUTTONS.map(({ id, disabled }) => [id, paintedLook(screen.getByTestId(id), disabled ? isOff : isBare)]));

describe('a web default Accordion under a pointer', () => {
  it.each(CELLS)('keeps every label readable in a $fill, $mode', ({ mode, fill }) => {
    const theme = themeOf(mode);
    draw(theme, FILLED[fill](panel()));
    expect(tooFaint(looks(), hovered(), groundsOf(fill, theme))).toEqual([]);
  });

  it.each(CELLS)('keeps the icon of its header at the number for a mark in a $fill, $mode', ({ mode, fill }) => {
    const theme = themeOf(mode);
    draw(theme, FILLED[fill](panel()));
    const { hovered: pointed, open } = icons();
    expect([...tooFaintIcon(pointed, hovered()), ...tooFaintIcon(open, theme.palette.background.paper)]).toEqual([]);
  });

  it.each(MODES)('draws that icon in the brand on the page, at the number for a mark: %s', (mode) => {
    const theme = themeOf(mode);
    draw(theme, panel());
    const { hovered: pointed } = icons();
    expect(tooFaintIcon(pointed, theme.palette.background.paper)).toEqual([]);
    if (tooFaintIcon(theme.palette.primary.main, theme.palette.background.paper).length === 0) expect(pointed).toBe(theme.palette.primary.main);
  });

  it.each(MODES)('is the wash alone on the page, and on a fill while it is disabled: %s', (mode) => {
    const theme = themeOf(mode);
    const wash = alpha(theme.palette.action.hover, ACCORDION_HOVER_ALPHA);
    draw(theme, panel());
    expect(hovered()).toBe(wash);
    cleanup();
    draw(theme, FILLED['primary Box'](panel(true)));
    expect(hovered()).toBe(wash);
  });
});
