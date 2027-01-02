import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { drawsUnreadableColours, OPAQUE } from './unreadable-brand.cases';
import { PT_BR_MAP_PREVIEW_COPY, PT_BR_TIMING_DIAGRAM_COPY } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider';
import { spelled } from '../../../tokens/__tests__/painted';
import { hintPaint } from '../../../tokens/hint-paint';
import { TIMING_PHASES } from '../../../tokens/ink.core';
import { Chart } from '../Chart/Chart';
import { MapPreview } from '../MapPreview/MapPreview';
import { RegionMap } from '../RegionMap/RegionMap';
import { Timeline } from '../Timeline/Timeline';
import { TimingDiagram } from '../TimingDiagram/TimingDiagram';

drawsUnreadableColours(
  { Chart, MapPreview, RegionMap, Timeline },
  (color) => (color.startsWith('color(') ? 'shown' : 'none'),
  (theme, scene) => <UiProvider theme={theme}>{scene}</UiProvider>,
  (glyph) => getComputedStyle(glyph).color,
);

const TIMING = { dns: 1, connect: 2, ssl: 3, request: 4, response: 5, total: 15 };
const GREYS = (color: string): object => Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((step) => [step, color]));

/** What only MUI's own theme states: the phases of a request and the ramp of greys. */
describe.each(OPAQUE)('a theme of MUI with %s', (color) => {
  const inTheme = (options: object, scene: React.ReactElement): void => void render(<ThemeProvider theme={createTheme(options)}>{scene}</ThemeProvider>);

  it.each(['waterfall', 'stacked'] as const)('as a phase: a bar of a %s carries its time in white', (variant) => {
    const timingPhases = Object.fromEntries(Object.keys(TIMING_PHASES).map((phase) => [phase, color]));
    inTheme({ uiInk: { timingPhases } }, <TimingDiagram data={TIMING} copy={PT_BR_TIMING_DIAGRAM_COPY} variant={variant} animated={false} />);
    expect(getComputedStyle(screen.getByTestId('timing-segment-response').querySelector('[data-testid="timing-label"]')!).color).toBe(spelled('#ffffff'));
  });

  it.each(['roadmap', 'satellite', 'terrain'] as const)('as its greys: the hint of a %s is white on a share of one', (mapType) => {
    const palette = { grey: GREYS(color) };
    expect(hintPaint(createTheme({ palette }))).toEqual({ backgroundColor: `color-mix(in srgb, ${color} 92%, transparent)`, color: '#fff' });
    inTheme({ palette }, <MapPreview center={{ lat: 10, lng: 20 }} mapType={mapType} animated={false} copy={PT_BR_MAP_PREVIEW_COPY} />);
    expect(screen.getByText(/10\.000000/)).toBeInTheDocument();
  });
});

/** MUI's own `Tooltip` reads the other ways to write a colour no better than we do. */
it('opens the bubble of a bar in white where the greys are wide-gamut', async () => {
  const color = 'color(display-p3 0.2 0.4 0.9)';
  const palette = { grey: GREYS(color) };
  render(<ThemeProvider theme={createTheme({ palette })}><TimingDiagram data={TIMING} copy={PT_BR_TIMING_DIAGRAM_COPY} variant="waterfall" animated={false} /></ThemeProvider>);
  fireEvent.mouseOver(screen.getByTestId('timing-segment-response'));
  const bubble = (await screen.findByText(/: 5ms$/)).closest('.MuiTooltip-tooltip')!;
  expect(getComputedStyle(bubble).color).toBe(spelled('#ffffff'));
});
