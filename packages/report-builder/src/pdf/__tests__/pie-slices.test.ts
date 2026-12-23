import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderReportPdf } from '..';
import { defineCatalog } from '../../catalog';
import { compileReport } from '../../compile';
import { PT_BR_REPORT_ENGINE_COPY } from '../../pt-BR';
import { renderReport } from '../../render';
import { reportSpecSchema } from '../../spec';
import { PdfCanvas } from '../canvas';
import { BASE_OPTIONS } from './models';

/**
 * The PDF pie draws the slices the screen draws: one fold, made by
 * `renderReport`, so an export never shows two values in one colour.
 */
const catalog = defineCatalog({
  entities: {
    loans: {
      label: 'Empréstimos',
      fields: {
        genre: {
          label: 'Gênero',
          type: 'string',
          role: 'dimension',
          // One label is another value's code: naming a slice twice would swap them.
          values: 'ABCDEFGH'.split('').map((value) => ({ value, label: value === 'A' ? 'B' : `Gênero ${value}` })),
        },
        copies: { label: 'Exemplares', type: 'number', role: 'measure' },
      },
    },
  },
});

function pieOf(count: number) {
  const spec = reportSpecSchema.parse({
    entity: 'loans',
    dimensions: [{ field: 'genre' }],
    measures: [{ field: 'copies', aggregation: 'sum', alias: 'total' }],
    presentation: { kind: 'chart', chartType: 'pie' },
  });
  const rows = 'ABCDEFGH'.slice(0, count).split('').map((genre, index) => ({ genre, total: 80 - index * 10 }));
  return renderReport(compileReport(spec, catalog), spec.presentation, catalog, rows, PT_BR_REPORT_ENGINE_COPY.labels);
}

async function draw(count: number) {
  const polygon = vi.spyOn(PdfCanvas.prototype, 'polygon');
  const text = vi.spyOn(PdfCanvas.prototype, 'text');
  await renderReportPdf({ blocks: [{ id: 'p', span: 12, status: 'ok', title: 'Gêneros', render: pieOf(count) }] }, BASE_OPTIONS);
  return {
    colours: polygon.mock.calls.map((call) => JSON.stringify(call[1])),
    said: text.mock.calls.map((call) => String(call[0])),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the PDF pie', () => {
  it('draws eight values as six slices, each its own colour, with the whole total', async () => {
    const { colours, said } = await draw(8);
    expect(colours).toHaveLength(6);
    expect(new Set(colours).size).toBe(6);
    // 30 + 20 + 10 of 360: the three smallest, so the shares still reach 100%.
    expect(said).toContain('Demais (3)');
    expect(said.filter((word) => /^\d+(,\d+)?\s?%$/.test(word))).toHaveLength(6);
    expect(said.some((word) => /^16,7\s?%$/.test(word))).toBe(true);
  });

  it('names each slice once, by its own label', async () => {
    const { said } = await draw(2);
    expect(said).toEqual(expect.arrayContaining(['B', 'Gênero B']));
  });
});
