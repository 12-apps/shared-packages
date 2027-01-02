import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { expect, it } from 'vitest';

import type { ChartRenderer } from './chart-ink.cases';
import { pagesOf } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { BOXES, type BoxGround } from '../../../../tokens/__tests__/reads-on-grounds';
import { paintsOf } from '../../../../tokens/__tests__/seen-in';
import { solveBrandPalette } from '../../../../tokens/brand-palette.js';
import { decomposeColor } from '../../../../tokens/color';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import type { ChartProps } from '../Chart.props.native';

/** What a pressed or pointed row of bars is marked by, and the first bar on it, as they are drawn. */
export interface PressedRow {
  fill: string;
  stroke: string;
  bar: string;
}

export interface PressedRenderer extends Pick<ChartRenderer, 'Chart' | 'Box' | 'wrap'> {
  pressRow: (card: HTMLElement) => Promise<PressedRow>;
  /** What lies over the fill of a dark card that its computed style does not say. */
  lifts?: readonly string[];
}

const ROWS: ChartProps['data'] = [
  { name: 'Mon', a: 10, b: 8 },
  { name: 'Tue', a: 12, b: 9 },
  { name: 'Wed', a: 11, b: 7 },
];
/** The default brand, and seven a store may have: a green, a blue, a black, a red, a brown, a violet and a pink. */
const BRANDS = [undefined, '#2e7d32', '#1e40af', '#111111', '#b91c1c', '#8b4513', '#6366f1', '#e91e63'];
const LOOKS: readonly (readonly [string, Partial<ChartProps>])[] = [
  ['default', {}],
  ['glass', { variant: 'glass' }],
  ['thin glass', { variant: 'glass', glass: true }],
  ['gradient', { variant: 'gradient', gradient: true }],
  ['minimal', { variant: 'minimal' }],
  ['neon', { variant: 'neon' }],
];
const GROUNDS: readonly (readonly [string, BoxGround | undefined])[] = [['the page', undefined], ...BOXES.map(([name, ground]) => [`a Box ${name}`, ground] as const)];
/** The grey main laid behind the row, in either mode. */
const MAIN_BAND = '#cccccc';

/** `color` laid on `ground` as a browser paints it: the alpha and each share in whole steps of 256. */
const laid = (ground: string, color: string): string => {
  const [over, under] = [decomposeColor(color).values, decomposeColor(ground).values];
  const alpha = Math.round((over[3] ?? 1) * 255);
  const part = (value = 0, share = 0): number => Math.round((value * share) / 255);
  return `rgb(${[0, 1, 2].map((at) => part(over[at], alpha) + part(under[at], 255 - alpha)).join(', ')})`;
};
/** What a page shows behind the chart: each element from the page's own colour up to `card`, laid one on the other. */
const paintedBehind = (card: HTMLElement, pages: readonly string[]): string[] => {
  const chain: Element[] = [];
  for (let node: Element | null = card; node && node !== document.body; node = node.parentElement) chain.unshift(node);
  return chain.reduce<string[]>((grounds, element) => {
    const paints = paintsOf(element).filter((paint) => paint && paint !== 'transparent');
    return paints.length > 0 ? grounds.flatMap((ground) => paints.map((paint) => laid(ground, paint))) : grounds;
  }, [...pages]);
};

/** The row under a pointer or a press, in a chart of bars, under the brands a store may have (FUT-8239). */
export const pressedRowCases = ({ Chart, Box, wrap, pressRow, lifts = [] }: PressedRenderer): void => {
  const pressed = async (mode: 'light' | 'dark', brand: string | undefined, look: Partial<ChartProps>, ground?: BoxGround) => {
    const theme = createUiTheme({ mode, ...(brand && { brandPalette: solveBrandPalette({ mode, primary: brand }) }) });
    const chart = <Chart data={ROWS} type="bar" series={[{ dataKey: 'a' }, { dataKey: 'b' }]} animate={false} {...look} />;
    render(wrap(theme, ground ? <Box {...ground}>{chart}</Box> : chart));
    const card = screen.getByTestId('chart');
    const row = await pressRow(card);
    const drawn = paintedBehind(card, pagesOf(theme));
    const cards = mode === 'dark' ? [...drawn, ...drawn.flatMap((one) => lifts.map((lift) => laid(one, lift)))] : drawn;
    cleanup();
    const least = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((one) => exactSeen(ink, one)));
    return {
      ...row,
      typed: theme.palette.primary.main,
      frameSeen: row.stroke === 'none' ? 1 : least(row.stroke, cards),
      barSeen: least(row.bar, row.fill === 'none' ? cards : cards.map((one) => inkOn(row.fill, one))),
    };
  };

  it.each(GROUNDS.flatMap(([on, ground]) => BRANDS.map((brand) => [on, brand, ground] as const)))('outlines the pressed row in dark and leaves its bars on the card, on %s, with the brand %s', async (_on, brand, ground) => {
    for (const [name, look] of LOOKS) {
      const { fill, barSeen, frameSeen } = await pressed('dark', brand, look, ground);
      expect(barSeen, `${name}, bar`).toBeGreaterThanOrEqual(3);
      expect(frameSeen, `${name}, frame`).toBeGreaterThanOrEqual(3);
      expect(fill, name).toBe('none');
    }
  });

  it.each(BRANDS)('lays a band of light black under the pressed row in light, with the brand %s', async (brand) => {
    const { fill, stroke, barSeen, typed } = await pressed('light', brand, {});
    expect([fill, stroke]).toEqual(['rgba(0, 0, 0, 0.16)', 'none']);
    expect(barSeen).toBeGreaterThanOrEqual(Math.min(3, exactSeen(typed, MAIN_BAND)));
  });

  it('outlines the pressed row of a neon chart in light too', async () => {
    const { fill, barSeen, frameSeen } = await pressed('light', undefined, { variant: 'neon' });
    expect(fill).toBe('none');
    expect(Math.min(barSeen, frameSeen)).toBeGreaterThanOrEqual(3);
  });
};
