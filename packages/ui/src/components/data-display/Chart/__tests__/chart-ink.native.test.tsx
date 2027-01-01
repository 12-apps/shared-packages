/** A chart reads at the contrast the theme declares, on native (FUT-8239). */
import * as React from 'react';
import { vi } from 'vitest';

import { chartInkCases } from './chart-ink.cases';
import { Box } from '../../../layout/Box/Box.native';
import { Chart } from '../Chart.native';
import { ChartTooltip } from '../ChartTooltip.native';
import type * as ChartTextModule from '../chart-text.native';
import { UiProvider } from '../../../../provider/UiProvider.native';

// jsdom lays nothing out: the chart is given the box a device would measure.
vi.mock('../../../layout/WidthQuery/useMeasure.native', () => ({ useMeasure: () => ({ measureProps: {}, width: 500, height: 400 }) }));
// Nor does it measure a text, which a chart waits for before it shows its drawing.
vi.mock('../chart-text.native', async (importOriginal) => ({
  ...(await importOriginal<typeof ChartTextModule>()),
  useLastSettled: <T,>(drawing: T) => ({ drawing, shown: true }),
}));

chartInkCases({
  Chart,
  Box,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
  inkOf: () => undefined,
  axisLine: (card) =>
    [...card.querySelectorAll('path[fill="none"]:not([stroke-opacity])')].find((path) => /^M[\d.]+,[\d.]+H/.test(path.getAttribute('d') ?? ''))!.getAttribute('stroke')!,
  spinnerInk: (spinner) => [...spinner.querySelectorAll('circle, path')].map((part) => part.getAttribute('stroke')).find(Boolean)!,
  tooltip: () => (
    <ChartTooltip
      words={{ place: 'Mon', values: [{ name: 'Sales', value: '10', index: 0 }] } as never}
      colorOf={() => '#1565c0'}
      anchor={{ x: 10, y: 10 }}
      frame={{ x0: 0, y0: 0, x1: 300, y1: 200 } as never}
      room={{ width: 300, height: 200 }}
      testID="t"
    />
  ),
});
