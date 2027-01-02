/** A chart's pies, its radar, its spinner, its tooltip and its legend read at the contrast the theme declares, on the web (FUT-8239). */
import { render } from '@testing-library/react';
import * as React from 'react';
import type * as Recharts from 'recharts';
import { expect, it, vi } from 'vitest';

import { chartInkCases } from './chart-ink.cases';
import { WEB_CHART, wrap } from './chart-ink.web.renderer';
import { Box } from '../../../layout/Box/Box';
import { Chart } from '../Chart';
import { ChartLegendContent } from '../ChartComposables';
import { settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { readsOnGrounds } from '../../../../tokens/__tests__/reads-on-grounds';

vi.mock('recharts', async (importOriginal) => (await import('./sized-recharts')).sized(await importOriginal<typeof Recharts>()));

chartInkCases(WEB_CHART, ['the rest']);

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
