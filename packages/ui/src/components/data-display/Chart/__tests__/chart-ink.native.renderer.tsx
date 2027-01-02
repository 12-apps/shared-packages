import * as React from 'react';

import type { ChartRenderer } from './chart-ink.cases';
import { Box } from '../../../layout/Box/Box.native';
import { Chart } from '../Chart.native';
import { ChartTooltip } from '../ChartTooltip.native';
import { UiProvider } from '../../../../provider/UiProvider.native';

/** The native chart, as the ink cases read it. Each file that draws it mocks what jsdom does not measure. */
export const NATIVE_CHART: ChartRenderer = {
  Chart,
  Box,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
  inkOf: () => undefined,
  axisLine: (card) =>
    [...card.querySelectorAll('path[fill="none"]:not([stroke-opacity])')].find((line) => /^M[\d.]+,[\d.]+H/.test(line.getAttribute('d') ?? ''))!.getAttribute('stroke')!,
  firstStop: (card) => getComputedStyle(card).backgroundColor,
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
};
