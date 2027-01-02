import { render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { expect, it } from 'vitest';

import type { HeatMapBaseProps } from '../HeatMap.base';
import { settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { type Mark, readsOnGrounds, type Renderer, type Word } from '../../../../tokens/__tests__/reads-on-grounds';

const ROWS = [{ key: 'mon', label: 'Mon' }, { key: 'tue', label: 'Tue' }];
const COLUMNS = [{ key: '9', label: '9am' }, { key: '10', label: '10am' }, { key: '11', label: '11am' }];
/** One cell of each tone, and one that was never measured. */
const CELLS = [0.1, 0.25, 0.4, 0.9, null, null].map((value, index) => ({
  row: ROWS[Math.floor(index / 3)]!.key,
  column: COLUMNS[index % 3]!.key,
  value,
  ...(index === 5 ? { reason: 'unmeasured' as const } : {}),
}));
const LABELS = { above: 'over', below: 'under', empty: 'no sale', unmeasured: 'not measured' };

const cell = ({ row, column }: (typeof CELLS)[number]): Element => screen.getByTestId(`heat-cell-${row}-${column}`);
/** The element that holds a cell's figure: the cell itself on the web, its text on native. */
const figure = (at: (typeof CELLS)[number]): Element => cell(at).querySelector('[dir]') ?? cell(at);

const words = (): Word[] => [
  ...[...ROWS, ...COLUMNS].map(({ label }): Word => [label, screen.getByText(label)]),
  ...['under', 'over', '— no sale', '— not measured'].map((text): Word => [text, within(screen.getByTestId('heat-legend')).getByText(text)]),
];

/** The figures, each on the tint of its tone. */
const onData = (): Word[] => CELLS.map((at) => [`the figure ${at.value}`, figure(at)]);

/** What each renderer draws the unmeasured ring in, given the box it marks. */
type RingOf = (marked: Element) => string;

const marks = (ringOf: RingOf) => (): Mark[] => {
  const swatch = screen.getByTestId('heat-legend-unmeasured').parentElement!.firstElementChild!;
  return [
    ['the ring in the cell', ringOf(cell(CELLS[5]!)), cell(CELLS[5]!)],
    // The legend's ring runs round its swatch, on what lies around the legend.
    ['the ring in the legend', ringOf(swatch), swatch.parentElement!],
  ];
};

/** Every word, figure and ring of a heat map, its legend included (FUT-8239). */
export function heatMapInkCases({ HeatMap, ringOf, ...renderer }: Renderer & { HeatMap: React.ComponentType<HeatMapBaseProps>; ringOf: RingOf }): void {
  const grid = (): React.JSX.Element => (
    <HeatMap
      rows={ROWS}
      columns={COLUMNS}
      cells={CELLS}
      scale={{ target: 0.3, strongAbove: 0.45, strongBelow: 0.18 }}
      formatValue={(value) => `${Math.round(value * 100)}%`}
      labels={LABELS}
      transpose={false}
      dataTestId="heat"
    />
  );

  it.each(['light', 'dark'] as const)('a swatch of the legend is the ground of the cells it names, %s', (mode) => {
    render(renderer.wrap(settingTheme(mode, 4.5, 3), grid()));
    const painted = (element: Element): string => getComputedStyle(element).backgroundColor;
    const swatchOf = (text: string): Element => within(screen.getByTestId('heat-legend')).getByText(text).parentElement!.firstElementChild!;
    for (const [text, at] of [['under', CELLS[1]!], ['over', CELLS[2]!], ['— not measured', CELLS[5]!]] as const) expect(painted(swatchOf(text)), text).toBe(painted(cell(at)));
  });

  readsOnGrounds('HeatMap', renderer, { 'the grid and its legend': { draw: grid, words, onData, marks: marks(ringOf) } });
}
