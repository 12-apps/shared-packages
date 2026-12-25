import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { ContentToolbar, FilterTrigger } from './index.native';
import type { ContentToolbarProps } from './ContentToolbar.types';
import { UiProvider } from '../../../provider/UiProvider.native';
import { getContrastRatio } from '../../../tokens/color';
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

/** react-native-web's one layout observer; a test hands it a box's width, as a device's layout pass does. */
const layout: { notify?: ResizeObserverCallback } = {};

class LaidOut {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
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

/** Gives a box a width and tells react-native-web, which reads it a tick later. */
async function layOut(testId: string, width: number): Promise<void> {
  const element = screen.getByTestId(testId);
  const readWidth = vi.fn(() => width);
  Object.defineProperty(element, 'offsetWidth', { configurable: true, get: readWidth });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 40 });
  act(() => layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver));
  await waitFor(() => expect(readWidth).toHaveBeenCalled());
}

/** An absence, awaited: the rule wants the removal waited for, and it costs nothing here. */
const absent = (testId: string): Promise<void> => waitFor(() => expect(screen.queryByTestId(testId)).toBeNull());

const checkbox = () => screen.getByTestId('t-select-all-checkbox');

describe('native ContentToolbar', () => {
  it('shows the text Select All from md, and no count while nothing is selected', async () => {
    renderAt(DESKTOP, <Selecting />);
    expect(screen.getByTestId('t-select-all')).toHaveTextContent('Selecionar tudo');
    await absent('t-select-all-checkbox');
    await absent('selected-count-indicator');
    expect(screen.getByTestId('right-slot')).toHaveTextContent('right');
  });

  it('selects all, shows Clear All and the count, then clears', async () => {
    renderAt(DESKTOP, <Selecting />);
    fireEvent.click(screen.getByTestId('t-select-all'));
    expect(screen.getByTestId('selected-count-indicator')).toHaveTextContent('3 selecionados');
    fireEvent.click(screen.getByTestId('t-clear-all'));
    await absent('selected-count-indicator');
    await absent('t-clear-all');
  });

  it('is a named checkbox below md that selects all and then clears', async () => {
    renderAt(PHONE, <Selecting />);
    await absent('t-select-all');
    expect(checkbox()).toHaveAttribute('aria-label', 'Selecionar todos os itens');
    expect(checkbox()).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(checkbox());
    expect(checkbox()).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('selected-count-indicator')).toHaveTextContent('3 selecionados');
    fireEvent.click(checkbox());
    await absent('selected-count-indicator');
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

  it('shows selectionExtra only while selecting, on its own line on a phone', async () => {
    const extra = <span data-testid="extra">Seleção: 48 produtos</span>;
    const { unmount } = renderAt(PHONE, <Toolbar selectionExtra={extra} />);
    await absent('extra');
    unmount();

    const phone = renderAt(PHONE, <Toolbar hasSelection selectedCount={20} selectionExtra={extra} />);
    expect(screen.getByTestId('extra')).toBeInTheDocument();
    expect(screen.getByTestId('selection-extra-break')).toBeInTheDocument();
    phone.unmount();

    renderAt(DESKTOP, <Toolbar hasSelection selectedCount={20} selectionExtra={extra} />);
    expect(screen.getByTestId('extra')).toBeInTheDocument();
    await absent('selection-extra-break');
  });

  it('wraps without leadingControls, and keeps one line with a sideways-scrolling leading group', async () => {
    const { unmount } = renderAt(PHONE, <Toolbar />);
    expect(getComputedStyle(screen.getByTestId('content-toolbar')).flexWrap).toBe('wrap');
    await absent('content-toolbar-leading');
    unmount();

    renderAt(PHONE, <Toolbar leadingControls={<span data-testid="busca">Buscar</span>} />);
    expect(getComputedStyle(screen.getByTestId('content-toolbar')).flexWrap).not.toBe('wrap');
    expect(getComputedStyle(screen.getByTestId('content-toolbar-controls')).flexWrap).not.toBe('wrap');
    const leading = screen.getByTestId('content-toolbar-leading');
    expect(within(leading).getByTestId('busca')).toBeInTheDocument();
    expect(['auto', 'scroll']).toContain(getComputedStyle(within(leading).getByTestId('content-toolbar-leading-scroll')).overflowX);
  });

  it('without leadingControls, lets the right-hand controls shrink to the line so they wrap inside a 320 phone', () => {
    const four = ['Ordenar', 'Visão', 'Tipo de conteúdo', 'Filtros'].map((name) => <span key={name}>{name}</span>);
    const { unmount } = renderAt(PHONE, <Toolbar rightControls={<>{four}</>} />);
    // A row with wrap but no shrink grows to its children and never wraps: the page would scroll sideways.
    const controls = getComputedStyle(screen.getByTestId('content-toolbar-controls'));
    expect([controls.flexWrap, controls.flexShrink]).toEqual(['wrap', '1']);
    unmount();
    // Beside a leading group the controls hold their width: the scrolling group is what gives way.
    renderAt(PHONE, <Toolbar rightControls={<>{four}</>} leadingControls={<span>Buscar</span>} />);
    expect(getComputedStyle(screen.getByTestId('content-toolbar-controls')).flexShrink).toBe('0');
  });

  it('exclusiveSelection: no Select All while browsing, only the selection while selecting', async () => {
    const leading = <span data-testid="busca">Buscar</span>;
    const { unmount } = renderAt(DESKTOP, <Toolbar exclusiveSelection leadingControls={leading} />);
    await absent('t-select-all');
    expect(screen.getByTestId('busca')).toBeInTheDocument();
    expect(screen.getByTestId('right-slot')).toBeInTheDocument();
    unmount();

    renderAt(DESKTOP, <Toolbar exclusiveSelection leadingControls={leading} hasSelection selectedCount={4} />);
    expect(screen.getByTestId('t-select-all')).toBeInTheDocument();
    expect(screen.getByTestId('selected-count-indicator')).toHaveTextContent('4 selecionados');
    await absent('busca');
    await absent('right-slot');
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

  it('pulls both clusters to the edges with edgeAlign, and not without it', () => {
    const theme = createUiTheme({ mode: 'light' });
    const pull = `${theme.spacing(-1.5)}px`;
    const { unmount } = renderAt(DESKTOP, <Toolbar edgeAlign />);
    expect(getComputedStyle(screen.getByTestId('content-toolbar-selection')).marginLeft).toBe(pull);
    expect(getComputedStyle(screen.getByTestId('content-toolbar-controls')).marginRight).toBe(pull);
    unmount();

    renderAt(DESKTOP, <Toolbar />);
    expect(getComputedStyle(screen.getByTestId('content-toolbar-selection')).marginLeft).toBe('0px');
    expect(getComputedStyle(screen.getByTestId('content-toolbar-controls')).marginRight).toBe('0px');
  });

  it('widens the right cluster gap while selecting, as the web does', () => {
    const { unmount } = renderAt(DESKTOP, <Toolbar />);
    expect(getComputedStyle(screen.getByTestId('content-toolbar-controls')).gap).toBe('5px');
    unmount();

    renderAt(DESKTOP, <Toolbar hasSelection selectedCount={2} />);
    expect(getComputedStyle(screen.getByTestId('content-toolbar-controls')).gap).toBe('14px');
  });

  it('on a phone, keeps the browsing cluster at its width and lets the selecting one shrink (ADR 0350)', () => {
    const flex = () => {
      const style = getComputedStyle(screen.getByTestId('content-toolbar-selection'));
      return [style.flexGrow, style.flexShrink];
    };
    const browsing = renderAt(PHONE, <Toolbar />);
    expect(flex()).toEqual(['0', '0']);
    browsing.unmount();

    const selecting = renderAt(PHONE, <Toolbar hasSelection selectedCount={20} />);
    expect(flex()).toEqual(['1', '1']);
    selecting.unmount();

    renderAt(DESKTOP, <Toolbar />);
    expect(flex()).toEqual(['1', '1']);
  });

  /** Whether a text run is cut to one line: react-native-web's `numberOfLines={1}`. */
  const oneLine = (el: HTMLElement): boolean => {
    const style = getComputedStyle(el);
    return style.whiteSpace === 'nowrap' || style.textOverflow === 'ellipsis';
  };
  const canShrink = (testId: string): string[] => {
    const style = getComputedStyle(screen.getByTestId(testId));
    return [style.flexShrink, style.minWidth];
  };

  it('wraps a long count on a 320 phone instead of cutting it with an ellipsis', () => {
    const long = '1234 produtos selecionados em todas as páginas do catálogo';
    renderAt(PHONE, <Toolbar hasSelection selectedCount={1234} selectedCountLabel={() => long} />);
    const count = screen.getByTestId('selected-count-indicator');
    expect(count).toHaveTextContent(long);
    expect(oneLine(count)).toBe(false);
    expect(canShrink('content-toolbar-count')[0]).toBe('1');
  });

  it('lets Clear All shrink and wrap its label beside leadingControls on a 320 phone', () => {
    renderAt(
      PHONE,
      <Toolbar hasSelection selectedCount={1} leadingControls={<span data-testid="categoria">Categoria</span>} />,
    );
    const label = within(screen.getByTestId('t-clear-all')).getByText('Limpar seleção');
    expect(oneLine(label)).toBe(false);
    expect(canShrink('content-toolbar-clear-all')[0]).toBe('1');
    expect(screen.getByTestId('t-clear-all')).toHaveAttribute('role', 'button');
  });

  it("wraps Clear All through the Button's wrapLabel, not as a ChoiceRow option (FUT-8467)", () => {
    renderAt(
      PHONE,
      <Toolbar hasSelection selectedCount={1} leadingControls={<span data-testid="categoria">Categoria</span>} />,
    );
    const button = screen.getByTestId('t-clear-all');
    const label = within(button).getByText('Limpar seleção');
    // `wrapLabel`'s rule: the label gives way to the button's width and breaks into lines.
    expect(oneLine(label)).toBe(false);
    expect(canShrink('content-toolbar-clear-all')[0]).toBe('1');
    expect([getComputedStyle(label).flexShrink, getComputedStyle(label).minWidth]).toEqual(['1', '0px']);
    // A plain button keeps its label's width; an option slot would stretch and grow it.
    expect(getComputedStyle(button).alignSelf).toBe('flex-start');
    expect(getComputedStyle(button).flexGrow).not.toBe('1');
  });

  it('never squeezes Clear All or the count below their longest word beside four leadingControls on a 320 phone', async () => {
    const four = ['Categoria', 'Status', 'Estoque', 'Fornecedor'].map((name) => <span key={name}>{name}</span>);
    renderAt(PHONE, <Toolbar hasSelection selectedCount={1} leadingControls={<>{four}</>} />);
    // Each word is drawn alone, so the hidden column is as wide as the longest one, never the whole label.
    const clearWords = screen.getByTestId('content-toolbar-clear-all-floor');
    const countWords = screen.getByTestId('content-toolbar-count-floor');
    expect([...clearWords.children].map((word) => word.textContent)).toEqual(['Limpar', 'seleção']);
    expect([...countWords.children].map((word) => word.textContent)).toEqual(['1', 'selecionado']);
    await layOut('content-toolbar-clear-all-floor', 66);
    await layOut('content-toolbar-count-floor', 77);
    await waitFor(() => expect(canShrink('content-toolbar-clear-all')).toEqual(['1', '66px']));
    expect(canShrink('content-toolbar-count')).toEqual(['1', '77px']);
    // Their cluster keeps the wider of the two; the scrolling leading group is what gives way.
    expect(canShrink('content-toolbar-selection')).toEqual(['1', '77px']);
    expect(canShrink('content-toolbar-leading')).toEqual(['1', '0px']);
    // The copies take no press, no focus and no reader: one Clear All button is reachable.
    expect(screen.getAllByRole('button', { name: 'Limpar seleção' })).toHaveLength(1);
    expect(screen.getAllByRole('button').map((button) => button.textContent)).not.toContain('seleção');
    for (const copy of [clearWords, countWords]) {
      expect(copy.closest('[aria-hidden="true"]')).toBeInstanceOf(HTMLElement);
      expect(copy.querySelectorAll('[tabindex="0"]')).toHaveLength(0);
    }
  });

  it('re-measures the count floor when the label grows to a longer word, and drops the cluster floor on deselect', async () => {
    const four = ['Categoria', 'Status', 'Estoque', 'Fornecedor'].map((name) => <span key={name}>{name}</span>);
    const toolbar = (count: number) => (
      <UiProvider theme={createUiTheme({ mode: 'light' })}>
        <Toolbar hasSelection={count > 0} selectedCount={count} leadingControls={<>{four}</>} />
      </UiProvider>
    );
    const { rerender } = renderAt(PHONE, <Toolbar hasSelection selectedCount={1} leadingControls={<>{four}</>} />);
    await layOut('content-toolbar-clear-all-floor', 66);
    await layOut('content-toolbar-count-floor', 77);
    await waitFor(() => expect(canShrink('content-toolbar-selection')).toEqual(['1', '77px']));
    // A second item turns "1 selecionado" into "2 selecionados": a longer word, so the floor follows it.
    rerender(toolbar(2));
    const countWords = screen.getByTestId('content-toolbar-count-floor');
    expect([...countWords.children].map((word) => word.textContent)).toEqual(['2', 'selecionados']);
    await layOut('content-toolbar-count-floor', 84);
    await waitFor(() => expect(canShrink('content-toolbar-count')).toEqual(['1', '84px']));
    expect(canShrink('content-toolbar-selection')).toEqual(['1', '84px']);
    expect(canShrink('content-toolbar-clear-all')).toEqual(['1', '66px']);
    // Nothing selected: the count leaves and the cluster holds no floor.
    rerender(toolbar(0));
    await absent('content-toolbar-count');
    expect(canShrink('content-toolbar-selection')[1]).toBe('0px');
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

  it('shows the count only when there are active filters to count', async () => {
    const { unmount } = renderAt(PHONE, <Toggle hasActiveFilters />);
    await absent('filter-btn-count');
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

  it('inks the label primary while filters are on, with or without a count', () => {
    const ink = () => getComputedStyle(screen.getByText('Filtros')).color;
    const idle = renderAt(PHONE, <Toggle />);
    const neutral = ink();
    idle.unmount();

    const flagged = renderAt(PHONE, <Toggle hasActiveFilters />);
    expect(ink()).not.toBe(neutral);
    const primary = ink();
    flagged.unmount();

    renderAt(PHONE, <Toggle activeCount={2} />);
    expect(ink()).toBe(primary);
  });

  // The platform's seeds by day and by night, and a blue whose contrastText (white, 3.68:1) the pill must not take.
  it.each([
    ['light', undefined],
    ['dark', undefined],
    ['light', '#3B82F6'],
  ] as const)('draws the count at 4.5:1 or more on its pill, %s %s (FUT-9056)', (mode, primary) => {
    setWindowWidth(PHONE);
    render(
      <UiProvider theme={createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } })}>
        <Toggle activeCount={3} />
      </UiProvider>,
    );
    const pill = screen.getByTestId('filter-btn-count');
    const ink = getComputedStyle(within(pill).getByText('3')).color;
    expect(getContrastRatio(ink, getComputedStyle(pill).backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });
});
