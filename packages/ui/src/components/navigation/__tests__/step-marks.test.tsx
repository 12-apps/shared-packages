/** The lines the tabs, the trail, the stepper and the workflow draw on what lies around them: each makes the theme's number for a mark (FUT-8234). */
import { useTheme } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { SETTINGS } from '../../../test-utils/contrast-grid';
import { webShell } from '../../../test-utils/contrast-shell';
import { lineOn } from '../../../test-utils/painted-words';
import type { UiTheme } from '../../../tokens/theme';
import { connectorInk } from '../../data-display/Stepper/Stepper.paint';
import { stepMark } from '../../utility/WorkflowStep/WorkflowStep.paint';
import { linkCrumb } from '../Breadcrumbs/Breadcrumbs.paint';
import { indicatorPaint } from '../Tabs/Tabs.inks';

/** A caller's own colour for the bar, which no theme solved. */
const STATED = '#f2c94c';

const MARKS: Record<string, (theme: UiTheme) => string> = {
  'the bar of a selected tab, where it starts': (theme) => indicatorPaint(theme).from,
  'the bar of a selected tab, where it ends': (theme) => indicatorPaint(theme).to,
  'the bar in a colour the caller states': (theme) => indicatorPaint(theme, STATED).from,
  'the line after a done step': (theme) => connectorInk(theme, true),
  'the line after a done workflow step': (theme) => stepMark(theme, theme.palette.primary),
  'the ring of a focused crumb': (theme) => linkCrumb(theme, 'default').ring,
};

/** Draws each mark with the theme the place hands its children. */
const Lines = () => {
  const theme = useTheme() as unknown as UiTheme;
  return Object.entries(MARKS).map(([name, inkOf]) => <div key={name} data-testid={name} style={{ backgroundColor: inkOf(theme) }} />);
};

afterEach(cleanup);
describe.each(SETTINGS)('$name', ({ theme, nonText }) => {
  it.each(Object.keys(webShell.places))('every line shows on the %s', (place) => {
    render(webShell.wrap(theme, webShell.places[place]?.(<Lines />)));
    const faint = Object.keys(MARKS)
      .map((name) => ({ name, ...lineOn(screen.getByTestId(name), theme.palette.background.default, ['background-color']) }))
      .filter(({ ratio, best }) => ratio < Math.min(nonText, best) - 0.005)
      .map(({ name, ink, grounds, ratio }) => `${name} ${ratio.toFixed(2)}: ${ink} on ${grounds.join(' / ')}`);
    expect(faint).toEqual([]);
  });
});
