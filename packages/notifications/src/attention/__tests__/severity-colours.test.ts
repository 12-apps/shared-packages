import { describe, expect, it } from 'vitest';

import { createTheme } from '@12-apps/ui/mui/styles';

import { severityFill, severityInk } from '../react';

/** What a host paints beside the button, such as a chart, in the colours of the button itself. */
const theme = createTheme({
  palette: { success: { main: '#006100', contrastText: '#f0fff0' }, warning: { main: '#ffb000', contrastText: '#201000' } },
});

describe('the raw colours of a severity', () => {
  it.each([
    ['calm', '#006100', '#f0fff0'],
    ['late', '#ffb000', '#201000'],
    ['spent', 'color-mix(in srgb, #ffb000 78%, black)', '#201000'],
  ] as const)('%s is filled and inked from the host theme', (severity, fill, ink) => {
    expect([severityFill(theme, severity), severityInk(theme, severity)]).toEqual([fill, ink]);
  });
});
