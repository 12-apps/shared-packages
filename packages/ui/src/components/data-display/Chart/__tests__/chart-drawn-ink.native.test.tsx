/** The row a press marks in a native chart of bars (FUT-8239). */
import { fireEvent, screen } from '@testing-library/react';
import { vi } from 'vitest';

import { NATIVE_CHART } from './chart-ink.native.renderer';
import { pressedRowCases } from './chart-pressed-row.cases';
import type * as ChartTextModule from '../chart-text.native';

// jsdom lays nothing out: the chart is given the box a device would measure.
vi.mock('../../../layout/WidthQuery/useMeasure.native', () => ({ useMeasure: () => ({ measureProps: {}, width: 500, height: 400 }) }));
// Nor does it measure a text, which a chart waits for before it shows its drawing.
vi.mock('../chart-text.native', async (importOriginal) => ({
  ...(await importOriginal<typeof ChartTextModule>()),
  useLastSettled: <T,>(drawing: T) => ({ drawing, shown: true }),
}));

pressedRowCases({
  ...NATIVE_CHART,
  pressRow: async () => {
    const target = screen.getByTestId('chart-press');
    const at = { clientX: 250, clientY: 150 };
    fireEvent.mouseDown(target, { ...at, buttons: 1 });
    fireEvent.mouseUp(target, at);
    fireEvent.click(target, at);
    const row = screen.getByTestId('chart-band').querySelector('path')!;
    const bar = screen.getByTestId('chart-plot').querySelector('path[fill]:not([fill="none"])')!;
    return { fill: row.getAttribute('fill')!, stroke: row.getAttribute('stroke') ?? 'none', bar: bar.getAttribute('fill')! };
  },
});
