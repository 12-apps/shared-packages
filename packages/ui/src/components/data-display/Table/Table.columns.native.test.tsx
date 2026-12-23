/**
 * The native `Table`'s responsive columns and their menu (FUT-7904): the
 * window's width hides the lowest-priority columns by the web's rule, and on
 * a phone the menu shows them again.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Table } from './Table.native';
import type { TableProps } from './Table.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { TABLE_DENSITY_METRICS } from './Table.metrics';
import { columnToggleReserve } from './TableColumns.native';

const windowWidth = vi.hoisted(() => ({ value: 390 }));

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    useWindowDimensions: () => ({ width: windowWidth.value, height: 844, scale: 1, fontScale: 1 }),
  };
});

const columns: TableProps['columns'] = [
  { key: 'name', label: 'Nome' },
  { key: 'qty', label: 'Quantidade' },
  { key: 'price', label: 'Preço' },
  { key: 'note', label: 'Observação do pedido para a cozinha' },
];
const data = [
  { id: 'a', name: 'Coxinha', qty: 3, price: 'R$ 6,00', note: 'Sem cebola' },
  { id: 'b', name: 'Pastel', qty: 1, price: 'R$ 8,00', note: '' },
];
/** The last two columns are the lowest priority. */
const priorities = [1, 2, 3, 4];

/** Draws the table in a window `width` wide (a phone by default): every render sets its own width. */
const draw = (props: Partial<TableProps> = {}, width = 390) => {
  windowWidth.value = width;
  return render(
    <UiProvider>
      <Table emptyText="Nada aqui" columns={columns} data={data} responsive columnPriorities={priorities} {...props} />
    </UiProvider>,
  );
};

const headerLabels = (): string[] =>
  columns.filter(column => screen.queryByTestId(`table-header-${column.key}`)).map(column => column.label);

const openMenu = async (): Promise<void> => {
  fireEvent.click(screen.getByRole('button', { name: 'Show or hide columns' }));
  await screen.findByRole('menu');
};

describe('native Table, responsive columns', () => {
  it('hides half the columns, the lowest priority, on a phone', () => {
    draw();
    expect(headerLabels()).toEqual(['Nome', 'Quantidade']);
    expect(screen.getByText('Coxinha')).toBeTruthy();
    expect(screen.queryAllByText('R$ 6,00')).toHaveLength(0);
  });

  it('hides a third of them on a tablet, and none on a wide window', () => {
    const { unmount } = draw({}, 1000);
    expect(headerLabels()).toEqual(['Nome', 'Quantidade', 'Preço']);
    unmount();
    draw({}, 1300);
    expect(headerLabels()).toHaveLength(4);
  });

  it('hides nothing with responsive off, or with no priorities', () => {
    const { unmount } = draw({ responsive: false });
    expect(headerLabels()).toHaveLength(4);
    unmount();
    draw({ columnPriorities: undefined });
    expect(headerLabels()).toHaveLength(4);
    expect(screen.queryAllByRole('button', { name: 'Show or hide columns' })).toHaveLength(0);
  });

  it('keeps a toggle when the caller hands new priorities of the same values', async () => {
    const { rerender } = draw();
    await openMenu();
    fireEvent.click(screen.getByTestId('table-column-price'));
    expect(headerLabels()).toContain('Preço');
    rerender(
      <UiProvider>
        <Table emptyText="Nada aqui" columns={columns} data={data} responsive columnPriorities={[1, 2, 3, 4]} />
      </UiProvider>,
    );
    expect(headerLabels()).toContain('Preço');
  });
});

describe('native Table, column menu', () => {
  it('names its button from the labels, and in English when a host pack has no columnMenu', () => {
    const { unmount } = draw({ labels: { columnMenu: 'Mostrar ou ocultar colunas' } });
    expect(screen.getByRole('button', { name: 'Mostrar ou ocultar colunas' })).toBeInTheDocument();
    unmount();
    draw({ labels: { sortBy: (column: string) => `Ordenar por ${column}` } });
    expect(screen.getByRole('button', { name: 'Show or hide columns' })).toBeInTheDocument();
  });

  it('shows only on a phone, with something hidden, unless showColumnToggle is off', () => {
    const { unmount } = draw({ showColumnToggle: false });
    // Something is hidden on the phone, so only the prop keeps the button away.
    expect(headerLabels()).toEqual(['Nome', 'Quantidade']);
    expect(screen.queryAllByRole('button', { name: 'Show or hide columns' })).toHaveLength(0);
    unmount();
    draw({}, 1000);
    expect(headerLabels()).toEqual(['Nome', 'Quantidade', 'Preço']);
    expect(screen.queryAllByRole('button', { name: 'Show or hide columns' })).toHaveLength(0);
  });

  it('keeps the last header label clear of the toggle, and only while the toggle shows', () => {
    const theme = createUiTheme();
    const padding = TABLE_DENSITY_METRICS.normal.headerPadding[1] * theme.density.factor;
    const reserve = columnToggleReserve(theme);
    expect(reserve).toBeGreaterThan(0);
    const { unmount } = draw();
    expect(screen.getByTestId('table-header-qty')).toHaveStyle({ paddingRight: `${padding + reserve}px` });
    expect(screen.getByTestId('table-header-name')).toHaveStyle({ paddingRight: `${padding}px` });
    unmount();
    draw({ showColumnToggle: false });
    expect(screen.getByTestId('table-header-qty')).toHaveStyle({ paddingRight: `${padding}px` });
  });

  it('lists every column with its state, and shows a hidden one again, staying open', async () => {
    draw();
    await openMenu();
    expect(screen.getByTestId('table-column-name-shown')).toBeTruthy();
    expect(screen.getByTestId('table-column-note-hidden')).toBeTruthy();
    // Each entry is a checkbox item, announced checked while its column shows.
    const note = screen.getByRole('menuitemcheckbox', { name: 'Observação do pedido para a cozinha' });
    expect(note).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('menuitemcheckbox', { name: 'Nome' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('table-column-note'));
    expect(headerLabels()).toContain('Observação do pedido para a cozinha');
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(screen.getByTestId('table-column-note-shown')).toBeTruthy();
    expect(screen.getByRole('menuitemcheckbox', { name: 'Observação do pedido para a cozinha' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Sem cebola')).toBeTruthy();
  });

  it('hides a shown column', async () => {
    draw();
    await openMenu();
    expect(screen.getByText('Coxinha')).toBeTruthy();
    fireEvent.click(screen.getByTestId('table-column-name'));
    expect(headerLabels()).toEqual(['Quantidade']);
    expect(screen.queryAllByText('Coxinha')).toHaveLength(0);
  });

  it('closes on the backdrop and on Escape', async () => {
    draw();
    await openMenu();
    fireEvent.click(screen.getByTestId('table-column-menu-backdrop'));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await openMenu();
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  });

  it('names its button in the caller’s words', () => {
    draw({ labels: { columnMenu: 'Mostrar ou ocultar colunas' } });
    expect(screen.getByRole('button', { name: 'Mostrar ou ocultar colunas' })).toBeTruthy();
  });
});
