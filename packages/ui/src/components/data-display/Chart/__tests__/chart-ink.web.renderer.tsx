import * as React from 'react';

import type { ChartRenderer } from './chart-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { Chart } from '../Chart';
import { ChartTooltipContent } from '../ChartComposables';
import { UiProvider } from '../../../../provider/UiProvider';
import { colourIn } from '../../../../tokens/__tests__/painted';
import type { UiTheme } from '../../../../tokens/theme';

export const wrap = (theme: UiTheme, children: React.ReactNode) => <UiProvider theme={theme}>{children}</UiProvider>;

/** The `fill` a text is drawn in: its own, or the one it inherits. */
export const fillOf = (text: Element): string | undefined => {
  for (let node: Element | null = text; node && node instanceof SVGElement; node = node.parentElement) {
    const fill = node.style.fill || node.getAttribute('fill');
    if (fill && fill !== 'none') return fill;
  }
  return undefined;
};

/** The web chart, as the ink cases read it. Each file that draws it mocks recharts with `sized`. */
export const WEB_CHART: ChartRenderer = {
  Chart: Chart as never,
  Box,
  wrap,
  inkOf: fillOf,
  axisLine: (card) => card.querySelector('.recharts-cartesian-axis-line')!.getAttribute('stroke')!,
  firstStop: (card) => colourIn(getComputedStyle(card).backgroundImage),
  spinnerInk: (spinner) => getComputedStyle(spinner).color,
  tooltip: () => <ChartTooltipContent active label="Mon" payload={[{ name: 'Sales', value: 10, color: '#1565c0' }]} />,
};
