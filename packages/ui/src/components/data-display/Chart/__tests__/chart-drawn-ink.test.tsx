/** The marks and words recharts draws from the chart's own ink, one look each (FUT-8239). */
import { useTheme } from '@mui/material/styles';
import { render } from '@testing-library/react';
import type * as Recharts from 'recharts';
import { ResponsiveContainer } from 'recharts';
import { expect, it, vi } from 'vitest';

import { wrap } from './chart-ink.web.renderer';
import type { ChartProps } from '../Chart.types';
import { renderChartByType } from '../chart-renderers';
import { settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';

vi.mock('recharts', async (importOriginal) => (await import('./sized-recharts')).sized(await importOriginal<typeof Recharts>()));

const ROWS = [
  { name: 'Mon', a: 10 },
  { name: 'Tue', a: 12 },
  { name: 'Wed', a: 9 },
];
const Marks = (props: ChartProps) => renderChartByType(props, useTheme());
const drawn = (text: number, props: Partial<ChartProps>) => {
  const theme = settingTheme('light', text, 3);
  const marks = <Marks data={ROWS} animate={false} series={[{ dataKey: 'a' }]} {...props} />;
  const { container } = render(wrap(theme, <ResponsiveContainer>{marks}</ResponsiveContainer>));
  return { container, onCard: (ink: string): number => exactSeen(ink, theme.palette.background.paper) };
};
const LOOKS = { default: 4.5, strict: 7 } as const;

it.each(Object.entries(LOOKS))("holds a radar's value axis on the card (%s)", (_name, text) => {
  const { container, onCard } = drawn(text, { type: 'radar' });
  const line = container.querySelector('.recharts-polar-radius-axis line')!;
  expect(onCard(line.getAttribute('stroke')!)).toBeGreaterThanOrEqual(3);
});

it.each(Object.entries(LOOKS))("holds both lines in a donut's hole on the card (%s)", (_name, text) => {
  const { container, onCard } = drawn(text, { type: 'pie', innerRadius: 40, centerLabel: { label: 'Total', value: '31' } });
  const lines = [...container.querySelectorAll<SVGTSpanElement>('tspan')].filter((line) => ['Total', '31'].includes(line.textContent ?? ''));
  expect(lines).toHaveLength(2);
  for (const line of lines) expect(onCard(line.style.fill)).toBeGreaterThanOrEqual(text);
});

it.each(Object.entries(LOOKS))("holds a slice's value on the card (%s)", (_name, text) => {
  const { container, onCard } = drawn(text, { type: 'pie', showValues: true, colors: ['#ffe082'] });
  const values = [...container.querySelectorAll('.recharts-pie-label-text')];
  expect(values).toHaveLength(3);
  for (const value of values) expect(onCard(value.getAttribute('fill')!)).toBeGreaterThanOrEqual(text);
});
