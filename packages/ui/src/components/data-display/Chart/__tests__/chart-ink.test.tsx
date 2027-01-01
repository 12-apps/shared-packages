/** A chart reads at the contrast the theme declares, on the web (FUT-8239). */
import { render } from '@testing-library/react';
import * as React from 'react';
import type * as Recharts from 'recharts';
import { expect, it, vi } from 'vitest';

import { chartInkCases } from './chart-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { Chart } from '../Chart';
import { ChartLegendContent, ChartTooltipContent } from '../ChartComposables';
import { UiProvider } from '../../../../provider/UiProvider';
import { settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { readsOnGrounds } from '../../../../tokens/__tests__/reads-on-grounds';
import type { UiTheme } from '../../../../tokens/theme';

// jsdom lays nothing out: the chart is given the box a browser would measure.
vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof Recharts>();
  return {
    ...actual,
    ResponsiveContainer: (props: Recharts.ResponsiveContainerProps) => <actual.ResponsiveContainer {...props} width={500} height={400} />,
    // A pie writes its values once its entrance is over, which waits for frames even at no duration.
    Pie: (props: Recharts.PieProps) => <actual.Pie {...props} isAnimationActive={false} />,
  };
});

const wrap = (theme: UiTheme, children: React.ReactNode) => <UiProvider theme={theme}>{children}</UiProvider>;

/** The `fill` a text is drawn in: its own, or the one it inherits. */
const fillOf = (text: Element): string | undefined => {
  for (let node: Element | null = text; node && node instanceof SVGElement; node = node.parentElement) {
    const fill = node.style.fill || node.getAttribute('fill');
    if (fill && fill !== 'none') return fill;
  }
  return undefined;
};

chartInkCases({
  Chart: Chart as never,
  Box,
  wrap,
  inkOf: fillOf,
  axisLine: (card) => card.querySelector('.recharts-cartesian-axis-line')!.getAttribute('stroke')!,
  spinnerInk: (spinner) => getComputedStyle(spinner).color,
  tooltip: () => <ChartTooltipContent active label="Mon" payload={[{ name: 'Sales', value: 10, color: '#1565c0' }]} />,
});

readsOnGrounds('ChartLegendContent on its own', { Box, wrap }, {
  legend: {
    draw: () => <ChartLegendContent payload={[{ value: 'Sales', color: '#1565c0' }]} />,
    words: () => [...document.querySelectorAll('p, span')].filter((node) => node.textContent === 'Sales').map((node) => ['Sales', node] as const),
  },
});

const ROWS = [
  { name: 'Mon', a: 10 },
  { name: 'Tue', a: 12 },
];

it('cuts the slices and the dots of a dark card in the card itself, not in white', () => {
  const theme = settingTheme('dark', 4.5, 3);
  const { container, rerender } = render(wrap(theme, <Chart data={ROWS} animate={false} type="pie" series={[{ dataKey: 'a' }]} />));
  const paper = theme.palette.background.paper;
  const slice = container.querySelector('.recharts-pie-sector path')!;
  expect(slice.getAttribute('stroke')).toBe(paper);
  rerender(wrap(theme, <Chart data={ROWS} animate={false} series={[{ dataKey: 'a' }]} />));
  const dot = container.querySelector('.recharts-line-dot')!;
  expect(dot.getAttribute('fill')).toBe(paper);
  expect(exactSeen(dot.getAttribute('fill')!, dot.getAttribute('stroke')!)).toBeGreaterThanOrEqual(3);
});
