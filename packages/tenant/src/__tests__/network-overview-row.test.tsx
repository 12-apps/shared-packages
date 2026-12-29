// @vitest-environment jsdom
/**
 * A row of the overview table is a table line (FUT-9280): the name at the
 * start, then each figure in its own fixed cell at the end, on one line on a
 * phone and on a wide window alike, for a group row and a unit row. A long
 * name wraps inside its own cell, and the name sits level with its figures,
 * never above them. Only a row too narrow to leave that cell 9.5rem wraps, the
 * figures then on their own line at the end (round 1: a nested name was 68 px).
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createWebTenantOverview, type TenantOverviewRead } from '../network/overview/react';
import { PLACES, VALUES, config } from './network-overview-fixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const READ: TenantOverviewRead = { state: 'ready', places: PLACES, values: VALUES, notices: [] };

function draw(compact: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: compact,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  const { NetworkOverview } = createWebTenantOverview(config());
  render(<NetworkOverview read={READ} onOpenPlace={vi.fn()} onOpenUnit={vi.fn()} onSeeNotice={vi.fn()} />);
}

/** Each drawn row's id, its line, its name's button, its name and its figures' box. */
function rows() {
  return screen.getAllByTestId(/^tenant-overview-row-/).map((row) => {
    const id = row.getAttribute('data-testid')!.replace('tenant-overview-row-', '');
    const cell = row.querySelector(`[data-testid^="tenant-overview-cell-${id}-"]`)!;
    const figures = cell.parentElement!.parentElement!;
    return {
      id,
      line: figures.parentElement!,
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

describe.each([
  ['on a phone', true, 80],
  ['on a wide window', false, 112],
])('a long name %s', (_, compact, cell) => {
  it('keeps a cell of 9.5rem or more beside its figures, and drops the figures under it only below that', () => {
    draw(compact);
    for (const { line, figures } of rows()) {
      // The row's own box is the container, inside the depth's step, so the step is out of the width it measures.
      expect(getComputedStyle(line.parentElement!).containerType).toBe('inline-size');
      const wraps = containerRules(line.className.split(' ').find((name) => name.startsWith('css-'))!);
      // FUT-9280 R1: a line that never wraps squeezed a nested name to 68 px at 390, one word a line, split mid-word.
      expect(wraps).toHaveLength(1);
      expect(wraps[0]!.body).toMatch(/flex-wrap:\s*wrap/);
      // Every row here keeps the toggle's place (40 and its gap), as the table holds groups.
      const cells = figures.children.length;
      const room = wraps[0]!.width * 16 - cells * cell - cells * 8 - (40 + 8);
      expect(room).toBeGreaterThanOrEqual(9.5 * 16);
      // Under that width the figures take their own line, at the end, under the header's columns.
      expect(getComputedStyle(figures).marginLeft).toBe('auto');
    }
  });
});
