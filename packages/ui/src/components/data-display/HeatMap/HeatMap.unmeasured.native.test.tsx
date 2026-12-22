import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { HeatMap } from './HeatMap.native';
import type { HeatMapProps } from './HeatMap.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';

const SOLD = { row: '1', column: '10', value: 0.58 };
const NO_SALE = { row: '1', column: '11', value: null };

/** Draws one row with the unmeasured words given, and reads the whole legend. */
function legendOf(cells: HeatMapProps['cells']): string | null {
  render(
    <UiProvider>
      <HeatMap
        rows={[{ key: '1', label: 'Seg' }]}
        columns={[
          { key: '10', label: '10h' },
          { key: '11', label: '11h' },
        ]}
        cells={cells}
        scale={{ target: 0.3, strongAbove: 0.45, strongBelow: 0.18 }}
        formatValue={(value) => `${Math.round(value * 100)}%`}
        labels={{
          above: 'acima da meta',
          below: 'abaixo da meta',
          empty: 'sem venda na hora',
          unmeasured: 'sem custo na hora',
        }}
        caption="Custo / vendas"
        transpose={false}
        dataTestId="hm"
      />
    </UiProvider>,
  );
  return screen.getByTestId('hm-legend').textContent;
}

describe('HeatMap (native): the unmeasured words in the legend', () => {
  afterEach(cleanup);

  it('stay out while no drawn cell is unmeasured', () => {
    expect(legendOf([SOLD, NO_SALE])).toBe('abaixo da metaacima da meta— sem venda na hora');
  });

  it('join once a drawn cell is unmeasured', () => {
    expect(legendOf([SOLD, { ...NO_SALE, reason: 'unmeasured' }])).toBe(
      'abaixo da metaacima da meta— sem venda na hora— sem custo na hora',
    );
  });
});
