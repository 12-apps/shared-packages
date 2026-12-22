import { act, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { ContentToolbar, FilterTrigger } from './index.native';
import type { ContentToolbarProps } from './ContentToolbar.types';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

/** jsdom lays nothing out: the window width is given here, under or over `md`. */
const PHONE = 320;
const DESKTOP = 1280;

const setWindowWidth = (width: number): void => {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, get: () => width });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
};

class LaidOut {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', LaidOut);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const countLabel = (n: number): string => `${n} ${n === 1 ? 'selecionado' : 'selecionados'}`;

function Toolbar(props: Partial<ContentToolbarProps>): React.JSX.Element {
  return (
    <ContentToolbar
      selectAllText="Selecionar tudo"
      clearAllText="Limpar seleção"
      selectAllLabel="Selecionar todos os itens"
      hasSelection={false}
      selectedCount={0}
      selectedCountLabel={countLabel}
      selectAll={vi.fn()}
      clearSelection={vi.fn()}
      selectAllTestId="t-select-all"
      clearAllTestId="t-clear-all"
      rightControls={<span data-testid="right-slot">right</span>}
      {...props}
    />
  );
}

/** A toolbar that owns its selection, as a page does. */
function Selecting({ total = 3, ...props }: Partial<ContentToolbarProps> & { total?: number }): React.JSX.Element {
  const [count, setCount] = React.useState(0);
  return (
    <Toolbar
      hasSelection={count > 0}
      selectedCount={count}
      allSelected={count === total}
      selectAll={() => setCount(total)}
      clearSelection={() => setCount(0)}
      {...props}
    />
  );
}

const renderAt = (width: number, ui: React.ReactElement, mode: 'light' | 'dark' = 'light') => {
  setWindowWidth(width);
  return render(<UiProvider theme={createUiTheme({ mode })}>{ui}</UiProvider>);
};

const checkbox = () => screen.getByTestId('t-select-all-checkbox');

describe('native ContentToolbar', () => {
  it('shows the text Select All from md, and no count while nothing is selected', () => {
    renderAt(DESKTOP, <Selecting />);
    expect(screen.getByTestId('t-select-all')).toHaveTextContent('Selecionar tudo');
    expect(screen.queryByTestId('t-select-all-checkbox')).toBeNull();
    expect(screen.queryByTestId('selected-count-indicator')).toBeNull();
    expect(screen.getByTestId('right-slot')).toHaveTextContent('right');
  });

  it('selects all, shows Clear All and the count, then clears', () => {
    renderAt(DESKTOP, <Selecting />);
    fireEvent.click(screen.getByTestId('t-select-all'));
    expect(screen.getByTestId('selected-count-indicator')).toHaveTextContent('3 selecionados');
    fireEvent.click(screen.getByTestId('t-clear-all'));
    expect(screen.queryByTestId('selected-count-indicator')).toBeNull();
    expect(screen.queryByTestId('t-clear-all')).toBeNull();
  });

  it('is a named checkbox below md that selects all and then clears', () => {
    renderAt(PHONE, <Selecting />);
    expect(screen.queryByTestId('t-select-all')).toBeNull();
    expect(checkbox()).toHaveAttribute('aria-label', 'Selecionar todos os itens');
    expect(checkbox()).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(checkbox());
    expect(checkbox()).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('selected-count-indicator')).toHaveTextContent('3 selecionados');
    fireEvent.click(checkbox());
    expect(screen.queryByTestId('selected-count-indicator')).toBeNull();
  });

  it('reads partial while only some are selected, and a press then selects all', () => {
    const selectAll = vi.fn();
    const clearSelection = vi.fn();
    renderAt(
      PHONE,
      <Toolbar hasSelection selectedCount={2} allSelected={false} selectAll={selectAll} clearSelection={clearSelection} />,
    );
    expect(checkbox()).toHaveAttribute('aria-checked', 'mixed');
    fireEvent.click(checkbox());
    expect(selectAll).toHaveBeenCalledTimes(1);
    expect(clearSelection).not.toHaveBeenCalled();
  });

  it('reads checked for any selection when allSelected is not given', () => {
    renderAt(PHONE, <Toolbar hasSelection selectedCount={1} />);
    expect(checkbox()).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('selected-count-indicator')).toHaveTextContent('1 selecionado');
  });

  it('renders the actions while browsing and while selecting', () => {
    const { rerender } = renderAt(DESKTOP, <Toolbar actions={<span data-testid="acoes">Ações</span>} />);
    expect(screen.getByTestId('acoes')).toBeInTheDocument();
    rerender(
      <UiProvider theme={createUiTheme({ mode: 'light' })}>
        <Toolbar hasSelection selectedCount={2} actions={<span data-testid="acoes">Ações</span>} />
      </UiProvider>,
    );
    expect(screen.getByTestId('acoes')).toBeInTheDocument();
  });

  it('shows selectionExtra only while selecting, on its own line on a phone', () => {
    const extra = <span data-testid="extra">Seleção: 48 produtos</span>;
    const { unmount } = renderAt(PHONE, <Toolbar selectionExtra={extra} />);
    expect(screen.queryByTestId('extra')).toBeNull();
    unmount();

    const phone = renderAt(PHONE, <Toolbar hasSelection selectedCount={20} selectionExtra={extra} />);
    expect(screen.getByTestId('extra')).toBeInTheDocument();
    expect(screen.getByTestId('selection-extra-break')).toBeInTheDocument();
    phone.unmount();

    renderAt(DESKTOP, <Toolbar hasSelection selectedCount={20} selectionExtra={extra} />);
    expect(screen.getByTestId('extra')).toBeInTheDocument();
    expect(screen.queryByTestId('selection-extra-break')).toBeNull();
  });

  it('wraps without leadingControls, and keeps one line with a sideways-scrolling leading group', () => {
    const { unmount } = renderAt(PHONE, <Toolbar />);
    expect(getComputedStyle(screen.getByTestId('content-toolbar')).flexWrap).toBe('wrap');
    expect(screen.queryByTestId('content-toolbar-leading')).toBeNull();
    unmount();

    renderAt(PHONE, <Toolbar leadingControls={<span data-testid="busca">Buscar</span>} />);
    expect(getComputedStyle(screen.getByTestId('content-toolbar')).flexWrap).not.toBe('wrap');
    expect(getComputedStyle(screen.getByTestId('content-toolbar-controls')).flexWrap).not.toBe('wrap');
    const leading = screen.getByTestId('content-toolbar-leading');
    expect(within(leading).getByTestId('busca')).toBeInTheDocument();
    expect(['auto', 'scroll']).toContain(getComputedStyle(within(leading).getByTestId('content-toolbar-leading-scroll')).overflowX);
  });

  it('exclusiveSelection: no Select All while browsing, only the selection while selecting', () => {
    const leading = <span data-testid="busca">Buscar</span>;
    const { unmount } = renderAt(DESKTOP, <Toolbar exclusiveSelection leadingControls={leading} />);
    expect(screen.queryByTestId('t-select-all')).toBeNull();
    expect(screen.getByTestId('busca')).toBeInTheDocument();
    expect(screen.getByTestId('right-slot')).toBeInTheDocument();
    unmount();

    renderAt(DESKTOP, <Toolbar exclusiveSelection leadingControls={leading} hasSelection selectedCount={4} />);
    expect(screen.getByTestId('t-select-all')).toBeInTheDocument();
    expect(screen.getByTestId('selected-count-indicator')).toHaveTextContent('4 selecionados');
    expect(screen.queryByTestId('busca')).toBeNull();
    expect(screen.queryByTestId('right-slot')).toBeNull();
  });

  it('keeps a long pt-BR selection on a 320 phone in dark mode', () => {
    renderAt(
      PHONE,
      <Toolbar
        hasSelection
        selectedCount={20}
        clearAllText="Limpar todos os filtros desta página"
        selectionExtra={<span data-testid="extra">Seleção: 48 produtos — todas as páginas</span>}
        actions={<span data-testid="acoes">Ações (20)</span>}
      />,
      'dark',
    );
    expect(screen.getByTestId('t-clear-all')).toHaveTextContent('Limpar todos os filtros desta página');
    expect(getComputedStyle(screen.getByTestId('content-toolbar-selection')).flexWrap).toBe('wrap');
    expect(screen.getByTestId('acoes')).toBeInTheDocument();
  });
});

describe('native FilterTrigger', () => {
  function Toggle(props: { activeCount?: number; hasActiveFilters?: boolean }): React.JSX.Element {
    const [open, setOpen] = React.useState(false);
    return <FilterTrigger open={open} onOpenChange={setOpen} data-testid="filter-btn" {...props} />;
  }

  it('toggles open, says so, and names the next action', () => {
    renderAt(PHONE, <Toggle />);
    const button = screen.getByTestId('filter-btn');
    expect(button).toHaveTextContent('Filtros');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveAttribute('aria-label', 'Open filters');
    fireEvent.click(button);
    expect(screen.getByTestId('filter-btn')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('filter-btn')).toHaveAttribute('aria-label', 'Close filters');
  });

  it('takes the caller words for the label and both names', () => {
    renderAt(
      PHONE,
      <FilterTrigger open label="Filters" openFiltersLabel="Abrir" closeFiltersLabel="Fechar" onOpenChange={vi.fn()} />,
    );
    const button = screen.getByTestId('toggle-filters-btn');
    expect(button).toHaveTextContent('Filters');
    expect(button).toHaveAttribute('aria-label', 'Fechar');
  });

  it('shows the count only when there are active filters to count', () => {
    const { unmount } = renderAt(PHONE, <Toggle hasActiveFilters />);
    expect(screen.queryByTestId('filter-btn-count')).toBeNull();
    unmount();
    renderAt(PHONE, <Toggle activeCount={3} />, 'dark');
    expect(screen.getByTestId('filter-btn-count')).toHaveTextContent('3');
  });

  it('paints the open wash only while open', () => {
    renderAt(PHONE, <Toggle />);
    const closed = getComputedStyle(screen.getByTestId('filter-btn')).backgroundColor;
    fireEvent.click(screen.getByTestId('filter-btn'));
    expect(getComputedStyle(screen.getByTestId('filter-btn')).backgroundColor).not.toBe(closed);
  });
});
