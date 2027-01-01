// @vitest-environment jsdom
/**
 * A row of the overview table is a table line (FUT-9280): the name at the
 * start, then each figure in its own fixed cell at the end, on one line on a
 * phone and on a wide window alike, for a group row and a unit row. A long
 * name wraps inside its own cell, and the name sits level with its figures,
 * never above them. Only a row too narrow to leave that cell 9.5rem wraps, the
 * figures then on their own line at the end (round 1: a nested name was 68 px).
 * A figure's cell holds a currency figure of seven digits on one line, with
 * its cents or without, on a phone too, where an 80 px one broke
 * "R$ 1.234.567" after the "R$" (FUT-9635).
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createWebTenantOverview } from '../network/overview/react';
import type { TenantOverviewValues } from '../network/overview/model';
import { FIGURES, PLACES, VALUES, config } from './network-overview-fixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function draw(compact: boolean, values: TenantOverviewValues = VALUES, figures = FIGURES, placeId?: string): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: compact,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  const { NetworkOverview } = createWebTenantOverview(config({ figures }));
  render(<NetworkOverview read={{ state: 'ready', places: PLACES, values, notices: [] }} placeId={placeId} onOpenPlace={vi.fn()} onOpenUnit={vi.fn()} onSeeNotice={vi.fn()} />);
}

/** Each drawn row's id, its line, its name's button, its name and its figures' box. */
function rows() {
  return screen.getAllByTestId(/^tenant-overview-row-/).map((row) => {
    const id = row.getAttribute('data-testid')!.replace('tenant-overview-row-', '');
    const cell = row.querySelector(`[data-testid^="tenant-overview-cell-${id}-"]`)!;
    const figures = cell.parentElement!.parentElement!;
    return {
      id,
      line: screen.getByTestId(`tenant-overview-line-${id}`),
      figures,
      open: screen.getByTestId(`tenant-overview-open-${id}`),
      name: screen.getByTestId(`tenant-overview-name-${id}`),
    };
  });
}

describe.each([
  ['on a phone', true],
  ['on a wide window', false],
])('a table row %s', (_, compact) => {
  it('keeps the name and its figures on one line, the figures at their fixed width', () => {
    draw(compact);
    const drawn = rows();
    expect(drawn.map((row) => row.id)).toEqual(expect.arrayContaining(['north', 'u2', 'u4']));
    for (const { line, figures } of drawn) {
      expect(getComputedStyle(line).flexDirection).toBe('row');
      // A wrapping line drops the figures under a name too long for the room left (FUT-9280).
      expect(getComputedStyle(line).flexWrap).not.toBe('wrap');
      expect(getComputedStyle(figures).flexShrink).toBe('0');
      // A figures box that grows pushes its cells off the header's columns.
      expect(getComputedStyle(figures).flexGrow).not.toBe('1');
    }
  });

  it('sits the name level with its figures and wraps a long one inside its cell', () => {
    draw(compact);
    for (const { open, name } of rows()) {
      // A column button 40 high puts the name at its top, above the figures centred beside it.
      expect(getComputedStyle(open).flexDirection).toBe('row');
      expect(getComputedStyle(open).alignItems).toBe('center');
      expect(getComputedStyle(name).overflowWrap).toBe('anywhere');
    }
  });

  it('a short store name keeps a 40px wide button', () => {
    draw(compact);
    // "Beta" gave a target 33 px wide (FUT-9782 R1-U3). The floor is the button's alone: a longer name sets its own width.
    for (const { open } of rows()) {
      expect([getComputedStyle(open).minWidth, getComputedStyle(open).minHeight]).toEqual(['2.5rem', '2.5rem']);
      expect(getComputedStyle(open).width).toBe('auto');
      expect(getComputedStyle(open).justifyContent).not.toBe('center');
    }
  });
});

/** The container rules the page's style sheets hold for one class: each one's width, in rem, and its body. */
function containerRules(className: string): { width: number; body: string }[] {
  const css = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText));
  return css.flatMap((text) => {
    const match = /^@container box-overview-row \(width < ([\d.]+)rem\)\s*\{(.*)\}$/s.exec(text);
    const [, width, body] = match ?? [];
    return width !== undefined && body?.includes(`.${className}`) ? [{ width: Number(width), body }] : [];
  });
}

/** A length the frame wrote in px or in rem, in px; 0 for one it did not write. */
const px = (length: string): number => (length === '' ? 0 : Number.parseFloat(length) * (length.endsWith('rem') ? 16 : 1));

describe.each([
  ['on a phone', true, 123, 16],
  ['on a wide window', false, 123, 24],
])('a long name %s', (_, compact, cell, step) => {
  it('keeps a cell of 9.5rem or more beside its figures, and drops the figures under it only below that', () => {
    draw(compact);
    for (const { line, figures } of rows()) {
      // The row's own box is the container: the whole row, the depth's step in it.
      expect(getComputedStyle(line.parentElement!).containerType).toBe('inline-size');
      const wraps = containerRules(line.className.split(' ').find((name) => name.startsWith('css-'))!);
      // FUT-9280 R1: a line that never wraps squeezed a nested name to 68 px at 390, one word a line, split mid-word.
      expect(wraps).toHaveLength(1);
      expect(wraps[0]!.body).toMatch(/flex-wrap:\s*wrap/);
      // Every row here keeps the toggle's place (40 and its gap), as the table holds groups; a nested one steps in too.
      const cells = figures.children.length;
      const room = wraps[0]!.width * 16 - cells * cell - cells * 8 - (40 + 8) - px(getComputedStyle(line.firstElementChild!).paddingLeft);
      expect(room).toBeGreaterThanOrEqual(9.5 * 16);
      // Under that width the figures take their own line, at the end, under the header's columns.
      expect(getComputedStyle(figures).marginLeft).toBe('auto');
    }
  });

  it('steps a nested row in at its name only, so its figures stay under the header at any depth', () => {
    draw(compact);
    const drawn = rows();
    // FUT-9635 R1-U2: the step on the whole row left a row five deep 244 px for two cells of 124, 12 px off the header.
    for (const { line } of drawn) expect(px(getComputedStyle(line.parentElement!).paddingLeft)).toBe(0);
    const steps = Object.fromEntries(drawn.map(({ id, line }) => [id, px(getComputedStyle(line.firstElementChild!).paddingLeft)]));
    // North is open at the top: its group and its unit are one level in.
    expect(steps).toMatchObject({ north: 0, 'north-a': step, u2: step, south: 0 });
  });

  it('gives the header the line of a row, so an open group\'s name is never squeezed beside the columns', () => {
    draw(compact, VALUES, FIGURES, 'north');
    const label = screen.getByTestId('tenant-overview-places-column');
    expect(label.textContent).toBe('North');
    const line = label.parentElement!.parentElement!;
    expect(getComputedStyle(line.parentElement!).containerType).toBe('inline-size');
    // The rule under the header is the whole header's, under its name's line and its columns' alike.
    const head = line.parentElement!.parentElement!;
    expect(getComputedStyle(head).borderBottomStyle).toBe('solid');
    expect(px(getComputedStyle(head).paddingBottom)).toBe(8);
    expect(getComputedStyle(line).borderBottomStyle).not.toBe('solid');
    // A row of its own around the line would size the line to its content: the line is as wide as the card.
    expect(getComputedStyle(head).flexDirection).not.toBe('row');
    expect(getComputedStyle(head).alignItems).not.toBe('center');
    // FUT-9635 R1-U1: beside two cells of 124 a group's name had 60 px at 390, "Belo Horizonte" on three lines.
    const wraps = containerRules(line.className.split(' ').find((name) => name.startsWith('css-'))!);
    expect(wraps).toHaveLength(1);
    expect(wraps[0]!.body).toMatch(/flex-wrap:\s*wrap/);
    const columns = screen.getByText('«Sales col»').parentElement!.parentElement!;
    expect(columns.parentElement).toBe(line);
    expect(columns.children).toHaveLength(2);
    // The header has no toggle and no step: it wraps where its name would have less than the floor, and not before.
    expect(wraps[0]!.width * 16 - 2 * cell - 2 * 8).toBeCloseTo(9.5 * 16, 3);
    // The columns' labels keep their widths at the end of the line, as a row's figures do.
    expect(getComputedStyle(columns).flexShrink).toBe('0');
    expect(getComputedStyle(columns).marginLeft).toBe('auto');
  });
});

/**
 * The largest figure a cell holds whole, as a host writes it with and without
 * cents, and what each takes on one line at the row's text size: 97.9 px and
 * 120.6 px in a browser (Roboto), measured, as jsdom lays out no text.
 */
const SEVEN_DIGITS = [
  ['R$ 9.999.999', 98, 0],
  ['R$ 9.999.999,00', 121, 2],
] as const;
const currency = (cents: number) =>
  FIGURES.map((figure) =>
    figure.key === 'sales'
      ? { ...figure, format: (total: number) => `R$ ${total.toLocaleString('pt-BR', { minimumFractionDigits: cents })}` }
      : figure,
  );

describe.each(
  SEVEN_DIGITS.flatMap(([text, width, cents]) => [
    [text, 'on a phone', true, width, cents] as const,
    [text, 'on a wide window', false, width, cents] as const,
  ]),
)('a currency figure of seven digits, %s, %s', (text, _, compact, width, cents) => {
  it('has a cell it fits on one line, in a unit row and a group row, under a header cell of the same width', () => {
    draw(compact, { ...VALUES, u2: { ...VALUES.u2, sales: 9_999_999 }, u1: {} }, currency(cents));
    const drawn = rows();
    const texts = drawn.map(({ id }) => screen.getByTestId(`tenant-overview-cell-${id}-sales`).textContent);
    // The unit's own number, and the sum of the group it is in.
    expect(texts.filter((drawnText) => drawnText === text).length).toBeGreaterThanOrEqual(2);
    const header = screen.getByText('«Sales col»').parentElement!;
    // FUT-9635 R2: two columns and their gap are the card's line at 320 (254 px). Two px wider, a device, whose
    // cells never give way, stacked the two columns in the header and in every row, where they were side by side.
    expect(header.parentElement!.children).toHaveLength(2);
    expect(px(getComputedStyle(header).width) * 2 + 8).toBeLessThanOrEqual(254);
    // A card narrower than the columns takes the same from every cell, the header's as a row's:
    // the columns' box stops at the line's width and its cells give way alike, so nothing leaves the card.
    expect(getComputedStyle(header.parentElement!).maxWidth).toBe('100%');
    expect(getComputedStyle(header.parentElement!).flexShrink).toBe('0');
    expect(getComputedStyle(header).flexShrink).toBe('1');
    for (const { figures } of drawn) {
      // The name never takes room from the figures: their box keeps its width beside it.
      expect(getComputedStyle(figures).flexShrink).toBe('0');
      expect(getComputedStyle(figures).maxWidth).toBe('100%');
      for (const cell of figures.children) {
        expect(px(getComputedStyle(cell).width)).toBeGreaterThanOrEqual(width);
        // A cell narrower or wider than its header's, or one that gives way when the header's does not, leaves the column.
        expect(getComputedStyle(cell).flexShrink).toBe(getComputedStyle(header).flexShrink);
        expect(getComputedStyle(cell).minWidth).toBe(getComputedStyle(header).minWidth);
        expect(getComputedStyle(cell).width).toBe(getComputedStyle(header).width);
        // One line whatever the font: a figure too long for its cell shows past it, never broken after its "R$".
        expect(getComputedStyle(cell.firstElementChild!).whiteSpace).toBe('nowrap');
      }
    }
  });
});

describe('a figure where a text can outgrow its cell', () => {
  afterEach(() => {
    vi.doUnmock('../network/overview/platform');
    vi.resetModules();
  });

  it('has no line limit, so one wider than the line wraps whole and is never cut', async () => {
    // FUT-9635 R2-C1: one line on a device is numberOfLines={1}, which cut "R$ 9.999.999,00" with "…" at a large font.
    vi.resetModules();
    vi.doMock('../network/overview/platform', async (original) => ({ ...(await original<typeof import('../network/overview/platform')>()), TEXT_OUTGROWS_PX: true }));
    const overview = await import('../network/overview/react');
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
    const { NetworkOverview } = overview.createWebTenantOverview(config());
    render(<NetworkOverview read={{ state: 'ready', places: PLACES, values: VALUES, notices: [] }} onOpenPlace={vi.fn()} onOpenUnit={vi.fn()} onSeeNotice={vi.fn()} />);
    const cells = screen.getAllByTestId(/^tenant-overview-cell-/);
    expect(cells.length).toBeGreaterThan(1);
    for (const cell of cells) expect(getComputedStyle(cell).whiteSpace).not.toBe('nowrap');
  });
});

/** What the page's style sheets say of one element on a phone or a touch screen. */
function touchRule(element: HTMLElement): string {
  const css = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText));
  return css.filter((text) => text.includes('(pointer: coarse)') && [...element.classList].some((name) => text.includes(`.${name}`))).join('\n');
}

it('a short name in the path keeps a 40px wide button on a touch screen, and its own width beside a mouse', () => {
  draw(true, VALUES, FIGURES, 'north-a');
  for (const step of screen.getAllByTestId(/^tenant-overview-path-/)) {
    expect(touchRule(step)).toMatch(/min-width:\s*2\.5rem/);
    expect(getComputedStyle(step).minWidth).toMatch(/^0(px)?$/);
  }
});
