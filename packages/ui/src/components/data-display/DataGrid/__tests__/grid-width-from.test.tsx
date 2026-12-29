/** A column's other size from a container width, on its header and its cells (`widthFrom`). */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PT_BR_DATA_GRID_COPY } from '../../../../pt-BR';
import { DataGrid } from '../DataGrid';
import type { GridColumn } from '../DataGrid.types';

interface Row extends Record<string, unknown> {
  id: string;
  name: string;
}

const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
const ownClass = (element: Element): string => element.className.split(' ').filter(Boolean).at(-1) ?? 'none';

const draw = (column: Partial<GridColumn<Row>>): Element[] => {
  render(
    <DataGrid<Row>
      rows={[{ id: 'a', name: 'Pastel' }]}
      emptyText="Nothing here"
      columns={[{ id: 'name', header: 'Name', accessor: 'name', ...column }]}
      copy={PT_BR_DATA_GRID_COPY}
    />,
  );
  return [screen.getByRole('columnheader', { name: 'Name' }), screen.getByRole('gridcell', { name: 'Pastel' })];
};

describe('widthFrom (web)', () => {
  it('writes the size in the query of the container it names, on the header and the cell', () => {
    for (const element of draw({ width: 200, widthFrom: { from: 'px(800)', container: 'page', size: '30%' } })) {
      const own = ownClass(element);
      const query = new RegExp(`@container box-page \\((?:min-width: ?|width ?>= ?)800px\\)\\s*\\{\\.${own}\\{width:\\s?30%;?\\}`);
      expect(allCss()).toMatch(query);
      expect(getComputedStyle(element).width).toBe('12.5rem');
    }
  });

  it('writes no query for a column without it', () => {
    for (const element of draw({ width: 210 })) {
      expect(allCss()).not.toMatch(new RegExp(`@container[^{]*\\{\\.${ownClass(element)}\\{`));
    }
  });
});
