import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderReportPdf, type ReportPdfOptions } from '..';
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

/** A pie by day, whose axis the host's own formatter reads. */
function pieByDay(count: number) {
  const days = defineCatalog({
    entities: {
      loans: {
        label: 'Empréstimos',
        fields: {
          lentAt: { label: 'Data', type: 'date', role: 'dimension' },
          copies: { label: 'Exemplares', type: 'number', role: 'measure' },
        },
      },
    },
  });
  const spec = reportSpecSchema.parse({
    entity: 'loans',
    dimensions: [{ field: 'lentAt', timeGrain: 'day', bucketFormat: 'weekday-day' }],
    measures: [{ field: 'copies', aggregation: 'sum', alias: 'total' }],
    presentation: { kind: 'chart', chartType: 'pie' },
  });
  const rows = Array.from({ length: count }, (_, index) => ({ lentAt_day: `2026-11-0${index + 1}`, total: 90 - index * 10 }));
  return renderReport(compileReport(spec, days), spec.presentation, days, rows, PT_BR_REPORT_ENGINE_COPY.labels);
}

function pieOfAmounts(amounts: number[]) {
  const spec = reportSpecSchema.parse({
    entity: 'loans',
    dimensions: [{ field: 'genre' }],
    measures: [{ field: 'copies', aggregation: 'sum', alias: 'total' }],
    presentation: { kind: 'chart', chartType: 'pie' },
  });
  const rows = amounts.map((total, index) => ({ genre: 'ABCDEFGH'[index] ?? '', total }));
  return renderReport(compileReport(spec, catalog), spec.presentation, catalog, rows, PT_BR_REPORT_ENGINE_COPY.labels);
}

const isShare = (word: string) => /^\d+(,\d+)?\s?%$/.test(word);

async function draw(count: number) {
  return drawRender(pieOf(count));
}

async function drawRender(render: ReturnType<typeof renderReport>, options: Partial<ReportPdfOptions> = {}) {
  const polygon = vi.spyOn(PdfCanvas.prototype, 'polygon');
  const text = vi.spyOn(PdfCanvas.prototype, 'text');
  await renderReportPdf({ blocks: [{ id: 'p', span: 12, status: 'ok', title: 'Gêneros', render }] }, { ...BASE_OPTIONS, ...options });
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
    expect(said.filter(isShare)).toHaveLength(6);
    expect(said.some((word) => /^16,7\s?%$/.test(word))).toBe(true);
  });

  it('names each slice once, by its own label', async () => {
    const { said } = await draw(2);
    expect(said).toEqual(expect.arrayContaining(['B', 'Gênero B']));
  });

  it.each([
    [[90, 80, 70, 60, 50, 30, -50], '7,9%'],
    [[90, 80, 70, 60, 50, 50, -50], '12,5%'],
  ])('draws every positive value of %j, a refund beside them', async (amounts, smallest) => {
    const { colours, said } = await drawRender(pieOfAmounts(amounts));
    expect(new Set(colours).size).toBe(6);
    expect(said).toEqual(expect.arrayContaining(['B', 'Gênero B', 'Gênero C', 'Gênero D', 'Gênero E', 'Gênero F']));
    expect(said.filter(isShare).map((share) => share.replace(/\s/g, ''))).toContain(smallest);
  });

  it("gives the host's date formatter the days and never the fold's name", async () => {
    const formatBucket = vi.fn((value: string) => {
      const [year, month, day] = value.split('-');
      if (!year || !month || !day) throw new RangeError(`Not a day: ${value}`);
      return `${day}/${month}`;
    });
    const { said } = await drawRender(pieByDay(9), { formatBucket });
    expect(said).toEqual(expect.arrayContaining(['01/11', '05/11', 'Demais (4)']));
    expect(formatBucket.mock.calls.map(([value]) => value)).not.toContain('Demais (4)');
  });
});
