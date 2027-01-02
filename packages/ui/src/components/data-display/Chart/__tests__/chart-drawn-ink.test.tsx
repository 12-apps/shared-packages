/** The marks and words recharts draws from the chart's own ink, one look each (FUT-8239). */
import { useTheme } from '@mui/material/styles';
import { fireEvent, render, waitFor } from '@testing-library/react';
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
const drawn = (text: number, props: Partial<ChartProps>, mode: 'light' | 'dark' = 'light') => {
  const theme = settingTheme(mode, text, 3);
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

/** The first `mark` the chart draws: recharts moves its marks, and follows the pointer, a frame later. */
const nextMark = (container: HTMLElement, mark: string): Promise<Element> =>
  waitFor(() => {
    const drawnMark = container.querySelector(mark);
    expect(drawnMark).not.toBeNull();
    return drawnMark!;
  });

/** What is drawn behind the row the pointer is on. */
const underPointer = (container: HTMLElement): Promise<Element> => {
  fireEvent.mouseMove(container.querySelector('.recharts-wrapper')!, { clientX: 250, clientY: 150 });
  return nextMark(container, '.recharts-tooltip-cursor');
};

/** The band, the grey it makes on the card, and the least the default bars read on it: on recharts' own #ccc, 2.7 in light and 1.8 in dark. */
it.each([
  ['light', 'rgba(0, 0, 0, 0.2)', 'rgb(204, 204, 204)', 2.7],
  ['dark', 'rgba(255, 255, 255, 0.2)', 'rgb(75, 75, 75)', 2.9],
] as const)('lays the band of the row under the pointer behind bars that show on it (%s)', async (mode, band, seen, least) => {
  const { container } = drawn(4.5, { type: 'bar' }, mode);
  const bar = await nextMark(container, '.recharts-bar-rectangle path');
  expect((await underPointer(container)).getAttribute('fill')).toBe(band);
  expect(exactSeen(bar.getAttribute('fill')!, seen)).toBeGreaterThanOrEqual(least);
});

it.each([
  ['light', 'rgba(0, 0, 0, 0.6)'],
  ['dark', 'rgba(255, 255, 255, 0.8)'],
] as const)('holds the line under the pointer on the card (%s)', async (mode, ink) => {
  const { container, onCard } = drawn(4.5, { type: 'line' }, mode);
  const stroke = (await underPointer(container)).getAttribute('stroke')!;
  expect(stroke).toBe(ink);
  expect(onCard(stroke)).toBeGreaterThanOrEqual(3);
});
