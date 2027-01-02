import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { expect, it } from 'vitest';

import { settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { colourIn, spelled } from '../../../../tokens/__tests__/painted';
import { readsOnGrounds, type Mark, type Renderer, type Word } from '../../../../tokens/__tests__/reads-on-grounds';
import type { UiTheme } from '../../../../tokens/theme';
import { DATA_VIZ_NEON } from '../../../../tokens/ink.core';
import { chartCard, glowOf } from '../Chart.ink';
import type { ChartProps } from '../Chart.props.native';

const ROWS: ChartProps['data'] = [
  { name: 'Mon', a: 10, b: 8, c: 6, d: 5, e: 4, f: 3 },
  { name: 'Tue', a: 12, b: 9, c: 7, d: 6, e: 5, f: 2 },
  { name: 'Wed', a: 11, b: 7, c: 8, d: 4, e: 6, f: 1 },
];
/** As many series as the theme has roles, so each takes its own. */
const SERIES: NonNullable<ChartProps['series']> = ['a', 'b', 'c', 'd', 'e', 'f'].map((dataKey) => ({ dataKey, name: `Series ${dataKey}` }));

/** Every card a chart draws. */
const LOOKS: Readonly<Record<string, Partial<ChartProps>>> = {
  default: {},
  elevated: { variant: 'elevated' },
  glass: { variant: 'glass' },
  'thin glass': { variant: 'glass', glass: true },
  gradient: { variant: 'gradient', gradient: true },
  'gradient off': { variant: 'gradient' },
  minimal: { variant: 'minimal' },
  neon: { variant: 'neon' },
};

/** Cards that paint what the default one paints, where one drawing is enough. */
const AS_DEFAULT = ['elevated', 'gradient off'];

/** A light colour, a mid grey and a dark one, as a host brings them. */
const HOST_COLORS = ['#ffe082', '#777777', '#1a237e'];

export interface ChartRenderer extends Renderer {
  Chart: React.ComponentType<ChartProps>;
  /** The colour a text of the drawing is written in, or nothing for a text that is its own `color`. */
  inkOf: (text: Element) => string | undefined;
  axisLine: (card: HTMLElement) => string;
  spinnerInk: (spinner: HTMLElement) => string;
  /** The tooltip of a row, open. */
  tooltip: (theme: UiTheme) => React.ReactNode;
  /** The first colour of a gradient card: native paints that one alone. */
  firstStop: (card: HTMLElement) => string;
}

const isSeen = (element: Element, card: Element): boolean => {
  for (let node: Element | null = element; node && node !== card; node = node.parentElement) {
    const { opacity, visibility } = getComputedStyle(node);
    if (opacity === '0' || visibility === 'hidden') return false;
  }
  return true;
};

/** The drawings of one test file: a file that held every one ran past a minute. */
type Part = 'lines' | 'the rest';

/** A chart's words, lines and default colours on each of its cards (FUT-8239). */
export function chartInkCases({ Chart, inkOf, axisLine, spinnerInk, tooltip, firstStop, ...renderer }: ChartRenderer, parts: readonly Part[]): void {
  const card = (): HTMLElement => screen.getByTestId('chart');
  /** Every word inside `root`, and that the `expected` ones are among them. */
  const wordsIn = (root: HTMLElement, expected: readonly string[]): Word[] => {
    const written = [...root.querySelectorAll('*')].filter(
      (node) => node.tagName !== 'STYLE' && [...node.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && child.textContent?.trim()) && isSeen(node, root),
    );
    expect(written.map((node) => node.textContent)).toEqual(expect.arrayContaining([...expected]));
    return written.map((node) => [node.textContent ?? '', node, inkOf(node)] as const);
  };
  const swatches = (names: readonly string[]): Mark[] =>
    names.map((name) => [name, getComputedStyle(screen.getByText(name).previousElementSibling!).backgroundColor, card()] as const);

  const chart = (props: Partial<ChartProps>) => (): React.JSX.Element => <Chart data={ROWS} animate={false} title="Sales" subtitle="By day" {...props} />;
  const head = ['Sales', 'By day'];

  const lines = Object.entries(LOOKS).map(
    ([name, look]) =>
      [
        `${name}, lines`,
        {
          draw: chart({ ...look, series: SERIES, xAxisLabel: 'Day', yAxisLabel: 'Units' }),
          words: () => wordsIn(card(), [...head, 'Mon', 'Day', 'Units', 'Series a']),
          marks: () => [['axis line', axisLine(card()), card()] as const, ...swatches(SERIES.map((one) => one.name!))],
        },
      ] as const,
  );
  const pies = Object.entries(LOOKS)
    .filter(([name]) => !AS_DEFAULT.includes(name))
    .map(
      ([name, look]) =>
        [
          `${name}, pie`,
          {
            draw: chart({ ...look, type: 'pie', series: [{ dataKey: 'a' }], colors: HOST_COLORS, showValues: true, innerRadius: 40, centerLabel: { label: 'Total', value: '33' } }),
            words: () => wordsIn(card(), [...head, '10', '12', '11', 'Total', '33']),
          },
        ] as const,
    );

  const spinners = Object.entries(LOOKS)
    .filter(([name]) => !AS_DEFAULT.includes(name))
    .flatMap(([name, look]) => [[`${name}, loading`, look] as const, [`${name}, loading, danger`, { ...look, color: 'danger' }] as const])
    .map(
      ([name, look]) =>
        [
          name,
          {
            draw: chart({ ...look, loading: true }),
            marks: () => [['spinner', spinnerInk(screen.getByTestId('chart-loading-spinner')), screen.getByTestId('chart-loading')]] as const,
          },
        ] as const,
    );

  if (parts.includes('lines')) readsOnGrounds('Chart', renderer, Object.fromEntries(lines));
  if (!parts.includes('the rest')) return;
  readsOnGrounds('Chart', renderer, {
    ...Object.fromEntries(pies),
    radar: { draw: chart({ type: 'radar', series: SERIES }), words: () => wordsIn(card(), [...head, 'Mon', 'Series a']) },
    ...Object.fromEntries(spinners),
    tooltip: {
      draw: (theme) => <div data-testid="tip">{tooltip(theme)}</div>,
      words: () => wordsIn(screen.getByTestId('tip'), ['Mon', 'Sales', '10']),
    },
  });

  const drawCard = (look: Partial<ChartProps>) => {
    const theme = settingTheme('light', 4.5, 3);
    const { primary } = theme.palette;
    render(renderer.wrap(theme, chart(look)()));
    return { style: getComputedStyle(card()), paints: chartCard(theme, look, { neon: DATA_VIZ_NEON, accent: primary, roles: [primary] }), glow: glowOf(primary) };
  };
  it.each([
    ['glass', { variant: 'glass' }, 'glass', 'glassBorder'],
    ['thin glass', { variant: 'glass', glass: true }, 'glass', 'glassBorder'],
    ['neon', { variant: 'neon' }, 'neon', 'neonBorder'],
  ] as const)('lays a %s card in its own colour and edge', (_name, look, ground, edge) => {
    const { style, paints } = drawCard(look);
    expect(spelled(style.backgroundColor)).toBe(spelled(paints[ground]));
    expect(spelled(style.borderTopColor)).toBe(spelled(paints[edge]));
  });

  it('starts a gradient card in the tint of its role', () => {
    const { paints } = drawCard({ variant: 'gradient', gradient: true });
    expect(spelled(firstStop(card()))).toBe(spelled(paints.stops![0]!));
  });

  it('lights a glowing card in its role', () => {
    const { style, glow } = drawCard({ glow: true });
    expect(colourIn(style.boxShadow)).toBe(spelled(glow.lit));
  });
}
