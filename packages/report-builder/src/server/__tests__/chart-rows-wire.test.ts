import { describe, expect, it } from 'vitest';

import { reportRenderSchema } from '../wire';

/** zod drops a key it does not know, so a field missing from the schema is lost in silence. */
describe('reportRenderSchema — the rows a chart is drawn from', () => {
  const chart = {
    kind: 'chart',
    chartSpec: { type: 'pie', xAxis: { key: 'genre' }, series: [{ key: 'total', label: 'Exemplares' }] },
    rows: [{ genre: 'NOV', total: 8 }],
  };

  it('keeps them, and which one is the fold', () => {
    const drawn = { chartRows: [{ genre: 'Romance', total: 8 }, { genre: 'Demais (2)', total: 3 }], foldedRow: 1 };
    expect(reportRenderSchema.parse({ ...chart, ...drawn })).toMatchObject(drawn);
  });

  it('reads a payload made before they existed', () => {
    expect(reportRenderSchema.parse(chart)).not.toHaveProperty('chartRows');
  });
});
