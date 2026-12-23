import { fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { Pagination } from './Pagination.native';
import type { PaginationProps } from './Pagination.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { textOutsideText } from '../../../test-utils/bare-text';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();

const draw = (props: Partial<PaginationProps> = {}): ReturnType<typeof vi.fn> => {
  const onChange = vi.fn();
  render(<Pagination pageSizeLabel="Mostrar" page={5} count={10} onChange={onChange} {...props} />);
  return onChange;
};

const names = (): (string | null)[] => screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));

describe('Pagination (native)', () => {
  it("is a navigation of buttons under the web's names, ids and order", () => {
    draw({ showFirstButton: true, showLastButton: true });
    expect(screen.getByRole('navigation')).toHaveAttribute('aria-label', 'pagination navigation');
    expect(names()).toEqual([
      'Go to first page',
      'Go to previous page',
      'Go to page 1',
      'Go to page 4',
      'page 5',
      'Go to page 6',
      'Go to page 10',
      'Go to next page',
      'Go to last page',
    ]);
    expect(screen.getAllByText('…')).toHaveLength(2);
    expect(screen.getByTestId('pagination-page-5')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('pagination-page-4')).not.toHaveAttribute('aria-current');
    for (const id of ['first', 'prev', 'next', 'last']) {
      expect(screen.getByTestId(`pagination-${id}`)).toBeInTheDocument();
    }
  });

  it('reports the press and the page each item goes to, the current one included', () => {
    const onChange = draw({ showFirstButton: true, showLastButton: true });
    for (const [id, page] of [['page-4', 4], ['prev', 4], ['next', 6], ['first', 1], ['last', 10], ['page-5', 5]] as const) {
      fireEvent.click(screen.getByTestId(`pagination-${id}`));
      expect(onChange).toHaveBeenLastCalledWith(expect.anything(), page);
    }
  });

  it('stops the steps at either end, and everything while disabled', () => {
    const onChange = draw({ page: 1, count: 1 });
    expect(screen.getByTestId('pagination-prev')).toBeDisabled();
    expect(screen.getByTestId('pagination-next')).toBeDisabled();
    expect(screen.getByTestId('pagination-page-1')).toBeEnabled();
    draw({ disabled: true, dataTestId: 'off', onChange });
    for (const button of within(screen.getByTestId('off')).getAllByRole('button')) {
      expect(button).toBeDisabled();
      fireEvent.click(button);
    }
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId('off-page-4')).toHaveStyle({ opacity: '0.38' });
    expect(screen.getByTestId('off-page-5')).toHaveStyle({ backgroundColor: theme.palette.action.selected });
  });

  it('is never wider than its parent, and starts a wrapped row at the left as the web does', () => {
    draw();
    expect(screen.getByTestId('pagination')).toHaveStyle({ maxWidth: '100%', flexWrap: 'wrap' });
    const list = screen.getByRole('list');
    expect(list).toHaveStyle({ flexWrap: 'wrap' });
    expect(list).not.toHaveStyle({ justifyContent: 'center' });
  });

  it('fills the current page and leaves the others on the ground', () => {
    draw();
    expect(screen.getByTestId('pagination-page-5')).toHaveStyle({ backgroundColor: theme.palette.primary.main, minHeight: '32px' });
    expect(screen.getByText('5')).toHaveStyle({ color: theme.palette.primary.contrastText });
    // The inline style: jsdom resolves text styles to react-native-web's own reset.
    expect(screen.getByText('5').style.fontWeight).toBe('500');
    expect(screen.getByTestId('pagination-page-4')).toHaveStyle({ borderTopColor: alpha('#000', 0.23) });
  });

  it.each([
    ['sm', '28px', '14px'],
    ['md', '32px', '14px'],
    ['lg', '44px', '18px'],
  ] as const)('draws %s at the web size', (size, side, fontSize) => {
    draw({ size });
    expect(screen.getByTestId('pagination-page-4')).toHaveStyle({ minWidth: side, minHeight: side });
    expect(screen.getByText('4').style.fontSize).toBe(fontSize);
  });

  it('draws minimal flat, the current page heavier and in the primary ink', () => {
    draw({ variant: 'minimal' });
    expect(screen.getByText('5')).toHaveStyle({ color: theme.palette.primary.main });
    expect(screen.getByText('5').style.fontWeight).toBe('600');
    expect(screen.getByText('4')).toHaveStyle({ color: theme.palette.text.secondary });
  });

  it('draws dots as pages only, named but with no number, step or ellipsis', () => {
    draw({ variant: 'dots', page: 2, count: 3, showFirstButton: true });
    expect(names()).toEqual(['Go to page 1', 'page 2', 'Go to page 3']);
    expect(screen.getByRole('navigation')).toHaveTextContent('');
  });

  it("takes the caller's icons, words and page info", () => {
    draw({
      nextIcon: <Text>depois</Text>,
      getItemAriaLabel: (type, page) => (type === 'page' ? `Página ${page}` : type),
      'aria-label': 'Páginas de pedidos',
      showPageInfo: true,
      pageInfoFormat: (page, count) => `Página ${page} de ${count}`,
      testID: 'orders',
    });
    expect(screen.getByRole('navigation', { name: 'Páginas de pedidos' })).toBeInTheDocument();
    expect(screen.getByTestId('orders-next')).toHaveTextContent('depois');
    expect(screen.getByRole('button', { name: 'Página 5' })).toBeInTheDocument();
    expect(screen.getByTestId('orders-info')).toHaveTextContent('Página 5 de 10');
  });

  it.each([
    ['firstIcon', 'first', 1],
    ['previousIcon', 'prev', 1],
    ['nextIcon', 'next', 10],
    ['lastIcon', 'last', 10],
  ] as const)("sets a string %s in the item's own text, disabled included", (slot, id, end) => {
    const steps = { showFirstButton: true, showLastButton: true, size: 'lg' } as const;
    draw({ ...steps, [slot]: '«' });
    draw({ ...steps, [slot]: <>«{1}</>, page: end, dataTestId: 'end' });
    for (const [root, words] of [['pagination', '«'], ['end', '«1']] as const) {
      const item = screen.getByTestId(`${root}-${id}`);
      expect(textOutsideText(item)).toEqual([]);
      const text = within(item).getByText(words);
      expect(text).toHaveStyle({ color: theme.palette.text.primary });
      expect([text.style.fontSize, text.style.fontWeight]).toEqual(['18px', '500']);
    }
    expect(screen.getByTestId(`end-${id}`)).toHaveStyle({ opacity: '0.38' });
  });

  it('changes the page size, raised above its neighbours while the list is open', () => {
    const onItemsPerPageChange = vi.fn();
    draw({ showItemsPerPage: true, itemsPerPage: 25, onItemsPerPageChange });
    expect(screen.getByText('Mostrar')).toBeInTheDocument();
    const field = screen.getByRole('combobox');
    expect(field).toHaveTextContent('25');
    fireEvent.click(field);
    expect(screen.getByTestId('pagination')).toHaveStyle({ zIndex: String(theme.zIndex.modal) });
    fireEvent.click(screen.getByRole('option', { name: '50' }));
    expect(onItemsPerPageChange).toHaveBeenCalledWith(50);
    expect(screen.getByTestId('pagination')).not.toHaveStyle({ zIndex: String(theme.zIndex.modal) });
  });

  it('locks the page size with the rest while disabled', () => {
    draw({ showItemsPerPage: true, onItemsPerPageChange: vi.fn(), disabled: true });
    const field = screen.getByRole('combobox');
    expect(field).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(field);
    expect(field).toHaveAttribute('aria-expanded', 'false');
  });

  it("lays the caller's style over its own", () => {
    draw({ style: { flexShrink: 1, maxWidth: 300 } });
    expect(screen.getByTestId('pagination')).toHaveStyle({ flexShrink: '1', maxWidth: '300px' });
  });

  it('draws no page-size select without a handler, as on the web', () => {
    draw({ showItemsPerPage: true });
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('draws its line in white over a dark ground', () => {
    render(
      <UiProvider theme={createUiTheme({ mode: 'dark' })}>
        <Pagination pageSizeLabel="Mostrar" page={1} count={3} onChange={vi.fn()} />
      </UiProvider>,
    );
    expect(screen.getByTestId('pagination-page-2')).toHaveStyle({ borderTopColor: alpha('#fff', 0.23) });
  });
});
