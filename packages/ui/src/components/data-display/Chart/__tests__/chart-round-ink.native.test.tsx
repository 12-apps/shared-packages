/** A chart's pies, its radar, its spinner and its tooltip read at the contrast the theme declares, on native (FUT-8239). */
import { vi } from 'vitest';

import { chartInkCases } from './chart-ink.cases';
import { NATIVE_CHART } from './chart-ink.native.renderer';
import type * as ChartTextModule from '../chart-text.native';

// jsdom lays nothing out: the chart is given the box a device would measure.
vi.mock('../../../layout/WidthQuery/useMeasure.native', () => ({ useMeasure: () => ({ measureProps: {}, width: 500, height: 400 }) }));
// Nor does it measure a text, which a chart waits for before it shows its drawing.
vi.mock('../chart-text.native', async (importOriginal) => ({
  ...(await importOriginal<typeof ChartTextModule>()),
  useLastSettled: <T,>(drawing: T) => ({ drawing, shown: true }),
}));

chartInkCases(NATIVE_CHART, ['the rest']);
