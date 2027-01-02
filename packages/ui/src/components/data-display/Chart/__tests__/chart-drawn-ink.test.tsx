/** The marks and words recharts draws from the chart's own ink, one look each (FUT-8239). */
import { createTheme, ThemeProvider, useTheme } from '@mui/material/styles';
import { fireEvent, render, waitFor } from '@testing-library/react';
import type * as Recharts from 'recharts';
import { ResponsiveContainer } from 'recharts';
import { expect, it, vi } from 'vitest';

import { fillOf, WEB_CHART, wrap } from './chart-ink.web.renderer';
import { pressedRowCases } from './chart-pressed-row.cases';
import { Chart } from '../Chart';
import { chartCard, glowOf } from '../Chart.ink';
import type { ChartProps } from '../Chart.types';
import { inkOfChart } from '../chart-internals';
import { renderChartByType } from '../chart-renderers';
import { settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { spelled } from '../../../../tokens/__tests__/painted';
import { DATA_VIZ_NEON } from '../../../../tokens/ink.core';
import { RAISED_PAPER_LIFT } from '../../../../tokens/raised-paper.core';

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
  return { container, theme, onCard: (ink: string): number => exactSeen(ink, theme.palette.background.paper) };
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

/** The band is a shadow on the white card, where the default bars make 3. On recharts' own #ccc they made 2.78. */
it('lays the band of the row under the pointer behind bars that show on it', async () => {
  const { container } = drawn(4.5, { type: 'bar' });
  const bar = await nextMark(container, '.recharts-bar-rectangle path');
  expect((await underPointer(container)).getAttribute('fill')).toBe('rgba(0, 0, 0, 0.16)');
  expect(exactSeen(bar.getAttribute('fill')!, 'rgb(214, 214, 214)')).toBeGreaterThanOrEqual(3);
});

pressedRowCases({
  ...WEB_CHART,
  lifts: RAISED_PAPER_LIFT,
  pressRow: async (card) => {
    const bar = await nextMark(card, '.recharts-bar-rectangle path');
    const row = await underPointer(card);
    return { fill: row.getAttribute('fill')!, stroke: row.getAttribute('stroke')!, bar: bar.getAttribute('fill')! };
  },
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

const CARD_RING: readonly (readonly [string, Partial<ChartProps>])[] = [
  ['line', { type: 'line' }],
  ['area', { type: 'area' }],
  ['radar', { type: 'radar' }],
  ['composed line', { type: 'composed', series: [{ dataKey: 'a', type: 'line' }] }],
  ['composed area', { type: 'composed', series: [{ dataKey: 'a', type: 'area' }] }],
];
it.each(CARD_RING)('rings the dot under the pointer in the card, in a %s', async (_name, props) => {
  const { container, theme } = drawn(4.5, props, 'dark');
  await underPointer(container);
  const dot = await nextMark(container, '.recharts-active-dot .recharts-dot');
  expect(dot.getAttribute('stroke')).toBe(theme.palette.background.paper);
});

it.each(CARD_RING.filter(([name]) => name.endsWith('line')))('fills the dots with the card, in a %s', async (_name, props) => {
  const { container, theme } = drawn(4.5, props, 'dark');
  expect((await nextMark(container, '.recharts-line-dot')).getAttribute('fill')).toBe(theme.palette.background.paper);
});

/** A neon chart, whose every line has a colour no other line of the library has, in the neon a host's theme states. */
const NEON = { ...DATA_VIZ_NEON, accent: '#00ff88', series: ['#ff8800', '#ffee00'] };
const neonChart = (props: Partial<ChartProps>) => {
  const theme = createTheme({ uiInk: { dataVizNeon: NEON } });
  const look: ChartProps = { data: ROWS, animate: false, variant: 'neon', series: [{ dataKey: 'a' }], ...props };
  const { container } = render(
    <ThemeProvider theme={theme}>
      <Chart {...look} data-testid="chart" />
    </ThemeProvider>,
  );
  return { container, ink: inkOfChart(theme, look), card: chartCard(theme, look, { neon: NEON, accent: theme.palette.primary, roles: [theme.palette.primary] }) };
};
const strokes = (container: HTMLElement, mark: string): Array<string | null> => {
  const marks = [...container.querySelectorAll(mark)];
  expect(marks).not.toHaveLength(0);
  return [...new Set(marks.map((one) => one.getAttribute('stroke')))];
};

it.each([['line'], ['scatter']] as const)("draws a %s chart's axes, their marks, names and grid in the chart's inks", (type) => {
  const { container, ink, card } = neonChart({ type, xAxisLabel: 'Day', yAxisLabel: 'Units' });
  expect(strokes(container, '.recharts-cartesian-axis-line')).toEqual([ink.axis]);
  expect(strokes(container, '.recharts-cartesian-axis-tick-line')).toEqual([ink.axis]);
  expect(strokes(container, '.recharts-cartesian-grid line')).toEqual([ink.grid.stroke]);
  expect(container.querySelector('.recharts-cartesian-grid line')!.getAttribute('stroke-opacity')).toBe(String(ink.grid.opacity));
  expect(spelled(getComputedStyle(container.querySelector('.recharts-cartesian-grid-horizontal line')!).getPropertyValue('stroke'))).toBe(spelled(card.neonGrid));
  const names = [...container.querySelectorAll('.recharts-label')];
  expect(names.map((name) => name.getAttribute('fill'))).toEqual([ink.axisName, ink.axisName]);
  const ticks = [...container.querySelectorAll('.recharts-cartesian-axis-tick-value')];
  expect([...new Set(ticks.map((tick) => fillOf(tick.querySelector('tspan')!)))]).toEqual([ink.tick]);
});

it("draws a radar's grid and a series in the chart's inks", async () => {
  const { container, ink } = neonChart({ type: 'radar' });
  expect(strokes(container, '.recharts-polar-grid [stroke]')).toEqual([ink.grid.stroke]);
  expect((await nextMark(container, '.recharts-radar-polygon path')).getAttribute('stroke')).toBe(NEON.series[0]);
});

it('fades a pulsing card from its role to nothing', () => {
  const { theme } = drawn(4.5, { type: 'line' });
  render(wrap(theme, <Chart data={ROWS} animate={false} pulse />));
  const pulses = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).map((rule) => rule.cssText).filter((text) => text.startsWith('@keyframes') && text.includes('box-shadow'));
  const { lit, out } = glowOf(theme.palette.primary);
  const colours = (pulses.at(-1)!.match(/#[0-9a-f]+|rgba?\([^)]*\)/gi) ?? []).map(spelled);
  expect(colours).toEqual([lit, out, out].map(spelled));
});
