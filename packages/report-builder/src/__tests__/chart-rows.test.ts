import { describe, expect, it } from 'vitest';

import { defineCatalog } from '../catalog';
import { compileReport } from '../compile';
import type { RenderLabelCopy } from '../copy';
import { EN_US_REPORT_ENGINE_COPY } from '../en-US';
import { executeCompiledQuery } from '../memory';
import { PT_BR_REPORT_ENGINE_COPY } from '../pt-BR';
import { renderReport } from '../render';
import { reportSpecSchema, type ReportSpecInput } from '../spec';

/**
 * The rows a chart is DRAWN from, against the rows its table and its export
 * read. The chart names a coded value by its label and never spends one colour
 * twice; the table keeps every value the query returned.
 */
const GENRES = [
  ['NOV', 'Romance', 800],
  ['POE', 'Poesia', 700],
  ['OTH', 'Outros', 600],
  ['BIO', 'Biografia', 500],
  ['SCI', 'Ciência', 400],
  ['ART', 'Arte', 30],
  ['LAW', 'Direito', 20],
  ['MAP', 'Mapas', 10],
] as const;

const catalog = defineCatalog({
  entities: {
    loans: {
      label: 'Empréstimos',
      fields: {
        genre: {
          label: 'Gênero',
          type: 'string',
          role: 'dimension',
          ordered: true,
          values: GENRES.map(([value, label]) => ({ value, label })),
        },
        shelf: { label: 'Estante', type: 'string', role: 'dimension' },
        copies: { label: 'Exemplares', type: 'number', role: 'measure' },
        days: { label: 'Dias', type: 'number', role: 'measure' },
      },
    },
  },
});

type ChartType = 'bar' | 'line' | 'area' | 'pie' | 'donut';

/** One loan per genre, eight of them, built afresh for each test. */
const loans = () => GENRES.map(([genre, , copies]) => ({ genre, copies, days: 1, shelf: 'A' }));
const PT_BR = PT_BR_REPORT_ENGINE_COPY.labels;

function chart(chartType: ChartType, rows: Array<Record<string, unknown>> = loans(), patch: Partial<ReportSpecInput> = {}, copy: RenderLabelCopy = PT_BR) {
  const spec = reportSpecSchema.parse({
    entity: 'loans',
    dimensions: [{ field: 'genre' }],
    measures: [{ field: 'copies', aggregation: 'sum', alias: 'total' }],
    presentation: { kind: 'chart', chartType },
    ...patch,
  });
  const query = compileReport(spec, catalog);
  const model = renderReport(query, spec.presentation, catalog, executeCompiledQuery(rows, query, copy.othersBucket), copy);
  if (model.kind !== 'chart') throw new Error(`Expected a chart model, got "${model.kind}".`);
  return { model, drawn: model.chartRows ?? model.rows };
}

const names = (rows: ReadonlyArray<Record<string, unknown>>) => rows.map((row) => row.genre);
const sum = (rows: ReadonlyArray<Record<string, unknown>>) => rows.reduce((total, row) => total + Number(row.total), 0);

describe('chart rows — a coded value reads as its label', () => {
  it.each<ChartType>(['bar', 'line', 'area', 'pie', 'donut'])('names it on a %s', (chartType) => {
    const { drawn } = chart(chartType, loans().slice(0, 2));
    expect(names(drawn).sort()).toEqual(['Poesia', 'Romance']);
  });

  it('keeps a value the catalog does not name as it is', () => {
    const { drawn } = chart('donut', [...loans().slice(0, 1), { genre: 'constructor', copies: 5 }, { genre: null, copies: 3 }]);
    expect(names(drawn)).toEqual(expect.arrayContaining(['Romance', 'constructor', null]));
  });

  it('names the axis of a split chart too', () => {
    const { drawn } = chart('bar', loans().slice(0, 2), { dimensions: [{ field: 'genre' }, { field: 'shelf' }] });
    expect(names(drawn).sort()).toEqual(['Poesia', 'Romance']);
  });

  it('leaves the codes in the rows the table and the export read', () => {
    const { model } = chart('donut', loans().slice(0, 2));
    expect(names(model.rows).sort()).toEqual(['NOV', 'POE']);
  });

  it('gives the table of a split chart the labels too, over the same codes', () => {
    const { model } = chart('bar', loans().slice(0, 2), { dimensions: [{ field: 'genre' }, { field: 'shelf' }] });
    expect(names(model.rows).sort()).toEqual(['NOV', 'POE']);
    expect(model.tableColumns[0]?.valueLabels).toMatchObject({ NOV: 'Romance', POE: 'Poesia' });
  });

  it('adds no labels to the table of a split chart over a plain field', () => {
    const { model } = chart('bar', loans().slice(0, 2), { dimensions: [{ field: 'shelf' }, { field: 'genre' }] });
    expect(model.tableColumns[0]).not.toHaveProperty('valueLabels');
  });

  it('carries no second row set when there is nothing to rename or fold', () => {
    const { model } = chart('bar', loans(), { dimensions: [{ field: 'shelf' }] });
    expect(model).not.toHaveProperty('chartRows');
  });
});

describe('chart rows — a pie never spends one colour twice', () => {
  it.each<ChartType>(['pie', 'donut'])('folds the smallest slices of a %s and keeps the total', (chartType) => {
    const { model, drawn } = chart(chartType);
    expect(drawn).toHaveLength(model.chartSpec.colorScheme?.length ?? 0);
    expect(new Set(names(drawn)).size).toBe(6);
    expect(sum(drawn)).toBe(sum(model.rows));
    expect(drawn.at(-1)).toMatchObject({ genre: 'Demais (3)', total: 60 });
  });

  it('still lists every value in the table', () => {
    const { model } = chart('donut');
    expect(names(model.rows).sort()).toEqual(loans().map((loan) => loan.genre).sort());
  });

  it('tells a real value called "Outros" apart from the fold', () => {
    const { drawn } = chart('donut');
    expect(drawn).toContainEqual({ genre: 'Outros', total: 600 });
    expect(names(drawn).filter((name) => name === 'Outros')).toHaveLength(1);
  });

  it('folds by size, not by position, and keeps the order of the rest', () => {
    const { drawn } = chart('pie', [...loans()].reverse(), { sort: [{ by: 'total', direction: 'asc' }] });
    expect(names(drawn)).toEqual(['Ciência', 'Biografia', 'Outros', 'Poesia', 'Romance', 'Demais (3)']);
  });

  it('folds nothing at six slices', () => {
    const { drawn } = chart('donut', loans().slice(0, 6));
    expect(names(drawn).sort()).toEqual(['Arte', 'Biografia', 'Ciência', 'Outros', 'Poesia', 'Romance']);
  });

  it('does not count a value with nothing to draw as a slice', () => {
    const { drawn } = chart('donut', loans().map((loan, index) => (index < 6 ? loan : { ...loan, copies: 0 })));
    expect(names(drawn)).toHaveLength(6);
    expect(names(drawn)).toContain('Arte');
  });

  it('never folds a measure whose parts do not add up', () => {
    const { drawn } = chart('pie', loans(), { measures: [{ field: 'days', aggregation: 'avg', alias: 'total' }] });
    expect(drawn).toHaveLength(8);
  });

  it('never folds the bars, which are not told apart by colour', () => {
    expect(chart('bar').drawn).toHaveLength(8);
  });

  it('names the fold in the reader\'s language, and without the new word still not as "Other"', () => {
    const older = { ...EN_US_REPORT_ENGINE_COPY.labels, foldedSlices: undefined };
    expect(names(chart('pie', loans(), {}, EN_US_REPORT_ENGINE_COPY.labels).drawn).at(-1)).toBe('Remaining (3)');
    expect(names(chart('pie', loans(), {}, older).drawn).at(-1)).toBe('Other (3)');
  });
});

describe('chart rows — a refund is never netted into the fold', () => {
  /** One loan per amount, on the plain field, so each name is its position. */
  const pie = (amounts: number[]) =>
    chart('pie', amounts.map((copies, index) => ({ shelf: `S${index}`, copies })), { dimensions: [{ field: 'shelf' }] });
  const drawnOf = (amounts: number[]) => pie(amounts).drawn.map((row) => [row.shelf, row.total]);

  it.each([
    [[90, 80, 70, 60, 50, 30, -50]],
    [[90, 80, 70, 60, 50, 50, -50]],
  ])('draws every positive value of %j as its own slice, the refund after them', (amounts) => {
    expect(drawnOf(amounts)).toEqual(amounts.map((amount, index) => [`S${index}`, amount]));
  });

  it('moves a refund after the slices and folds only what is positive', () => {
    const { model, drawn } = pie([-50, 90, 80, 70, 60, 50, 30, 20]);
    expect(drawn.map((row) => [row.shelf, row.total])).toEqual([
      ['S1', 90], ['S2', 80], ['S3', 70], ['S4', 60], ['S5', 50], ['Demais (2)', 50], ['S0', -50],
    ]);
    expect(model.foldedRow).toBe(5);
    expect(sum(drawn)).toBe(sum(model.rows));
  });
});

describe('chart rows — the leftover the query already made', () => {
  const limited = (amounts: number[], limit: number, name = (index: number) => `S${index}`) =>
    chart(
      'pie',
      amounts.map((copies, index) => ({ shelf: name(index), copies })),
      { dimensions: [{ field: 'shelf' }], sort: [{ by: 'total', direction: 'desc' }], limit },
    );

  it.each([
    ['small', [100, 90, 80, 70, 60, 50, 40, 3, 2, 2, 1, 1], 99],
    ['larger than every slice', [100, 90, 80, 70, 60, 50, 40, 39, 38, 37, 36, 35], 275],
  ])('merges a %s remainder into the one leftover slice, with no number', (_size, amounts, rest) => {
    const { model, drawn } = limited(amounts, 7);
    expect(drawn.map((row) => row.shelf)).toEqual(['S0', 'S1', 'S2', 'S3', 'S4', 'Outros']);
    expect(drawn.at(-1)?.total).toBe(rest);
    expect(sum(drawn)).toBe(sum(model.rows));
  });

  it('leaves the remainder as it is while the slices fit', () => {
    const { drawn } = limited([100, 90, 80, 70, 60, 50, 40], 5);
    expect(drawn.map((row) => [row.shelf, row.total])).toEqual([['S0', 100], ['S1', 90], ['S2', 80], ['S3', 70], ['S4', 60], ['Outros', 90]]);
  });

  it('still counts the fold when the limit cut nothing, though a value is called "Outros"', () => {
    const { drawn } = limited([100, 90, 80, 70, 60, 50, 40], 7, (index) => (index === 6 ? 'Outros' : `S${index}`));
    expect(drawn.at(-1)).toEqual({ shelf: 'Demais (2)', total: 90 });
  });
});

describe('chart legend — a round chart names its slices', () => {
  it.each<ChartType>(['pie', 'donut'])('shows one on a one-measure %s', (chartType) => {
    expect(chart(chartType, loans().slice(0, 1)).model.chartSpec.legend).toBe(true);
  });

  it.each<ChartType>(['pie', 'donut'])('shows one on a %s of eight values, folded to six', (chartType) => {
    expect(chart(chartType).model.chartSpec.legend).toBe(true);
  });

  it('shows none past six entries, where its lines would cover the slices', () => {
    const refund = { genre: 'ZZZ', copies: -5, days: 1, shelf: 'A' };
    const average = { measures: [{ field: 'copies', aggregation: 'avg' as const, alias: 'total' }] };
    expect(chart('donut', [...loans(), refund]).model.chartSpec.legend).toBe(false);
    expect(chart('pie', loans(), average).model.chartSpec.legend).toBe(false);
    expect(chart('pie', loans().slice(0, 6), average).model.chartSpec.legend).toBe(true);
  });

  it.each<ChartType>(['bar', 'line', 'area'])('shows none on a one-measure %s, whose axis names the values', (chartType) => {
    expect(chart(chartType).model.chartSpec.legend).toBe(false);
  });
});
