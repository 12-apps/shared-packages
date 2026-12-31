/** A column's `minChars` is a device's: on the web the table widens a column to its longest word by itself. */
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { EN_US_DATA_GRID_COPY } from '../../../../en-US';
import { DataGrid } from '../DataGrid';
import type { GridColumn } from '../DataGrid.types';

interface Row extends Record<string, unknown> {
  id: string;
  name: string;
}

const drawn = (column: Partial<GridColumn<Row>>): string => {
  const { container, unmount } = render(
    <DataGrid<Row>
      rows={[{ id: 'a', name: 'Lighthouse' }]}
      columns={[{ id: 'name', header: 'Name', accessor: 'name', ...column }]}
      getRowId={(row) => row.id}
      emptyText="Nothing here"
      copy={EN_US_DATA_GRID_COPY}
    />,
  );
  const styles = [...container.querySelectorAll('*')].map((element) => getComputedStyle(element).cssText);
  const html = `${container.innerHTML}\n${styles.join('\n')}`;
  unmount();
  // React numbers its ids anew at each mount.
  return html.replace(/:r[0-9a-z]+:|«r[0-9a-z]+»|_r_[0-9a-z]+_/g, 'id');
};

describe("a grid column's minChars on the web", () => {
  it('changes neither the DOM nor the styles', () => {
    expect(drawn({ minChars: 40 })).toBe(drawn({}));
    // The comparison sees a width a column does ask for.
    expect(drawn({ minWidth: 400 })).not.toBe(drawn({}));
  });
});
