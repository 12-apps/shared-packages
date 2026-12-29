import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { Platform, UIManager } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MenuSelect } from './menu.native';
import type { SelectOption, SelectValue } from './Select.types.native';

import { drawnAt, layOut } from '../../../platform/__tests__/laid-out';

/**
 * The native `MenuSelect` that takes any number of options, and what a screen
 * may say of its open list.
 */
const OPTIONS: SelectOption[] = [
  { value: 'caixa', label: 'Caixa' },
  { value: 'gerente', label: 'Gerente' },
  { value: 'estoque', label: 'Estoque', disabled: true },
  { value: 'entrega', label: 'Entrega' },
];

const trigger = (): HTMLElement => screen.getByRole('combobox');
const row = (name: string): HTMLElement => screen.getByRole('option', { name });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('MenuSelect multiple (native)', () => {
  it('stays open while options are chosen, and reports each choice', () => {
    const onChange = vi.fn();
    render(<MenuSelect multiple aria-label="Cargos" options={OPTIONS} defaultValue={['gerente']} onChange={onChange} />);
    fireEvent.click(trigger());
    fireEvent.click(row('Caixa'));
    expect(onChange).toHaveBeenLastCalledWith({ target: { value: ['gerente', 'caixa'] } }, OPTIONS[0]);
    expect(row('Caixa')).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(row('Gerente'));
    expect(onChange).toHaveBeenLastCalledWith({ target: { value: ['caixa'] } }, OPTIONS[1]);
    expect(row('Gerente')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('listbox')).toHaveAttribute('aria-multiselectable', 'true');
  });

  it('leaves the choice to the caller when it is controlled', () => {
    const onChange = vi.fn();
    render(<MenuSelect multiple aria-label="Cargos" options={OPTIONS} value={[]} onChange={onChange} />);
    fireEvent.click(trigger());
    fireEvent.click(row('Caixa'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(row('Caixa')).toHaveAttribute('aria-selected', 'false');
  });

  it('does not choose a disabled option', () => {
    const onChange = vi.fn();
    render(<MenuSelect multiple aria-label="Cargos" options={OPTIONS} onChange={onChange} />);
    fireEvent.click(trigger());
    fireEvent.click(row('Estoque'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('says of every row on a phone whether it is checked', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios' as never);
    render(<MenuSelect multiple aria-label="Cargos" options={OPTIONS} defaultValue={['gerente']} />);
    fireEvent.click(trigger());
    expect(screen.getByRole('checkbox', { name: 'Gerente' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('checkbox', { name: 'Caixa' })).toHaveAttribute('aria-checked', 'false');
  });

  it('closes on Escape with the choice kept', async () => {
    render(<MenuSelect multiple aria-label="Cargos" options={OPTIONS} />);
    fireEvent.click(trigger());
    fireEvent.click(row('Entrega'));
    fireEvent.keyDown(row('Entrega'), { key: 'Escape' });
    fireEvent.keyUp(row('Entrega'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(trigger()).toHaveTextContent('Entrega');
  });
});

describe('MenuSelect (native): the closed field', () => {
  it('reads what is chosen in the list\'s order, and the placeholder with none', () => {
    const { rerender } = render(<MenuSelect multiple aria-label="Cargos" placeholder="Escolha" options={OPTIONS} value={['entrega', 'caixa']} />);
    expect(trigger()).toHaveTextContent('Caixa, Entrega');
    rerender(<MenuSelect multiple aria-label="Cargos" placeholder="Escolha" options={OPTIONS} value={[]} />);
    expect(trigger()).toHaveTextContent('Escolha');
  });

  it('draws renderValue\'s words, and asks it for an empty field only with displayEmpty', () => {
    const say = (value: SelectValue[]): string => `${value.length} cargos`;
    const { rerender } = render(<MenuSelect multiple aria-label="Cargos" options={OPTIONS} value={['caixa']} renderValue={say} />);
    expect(trigger()).toHaveTextContent('1 cargos');
    rerender(<MenuSelect multiple aria-label="Cargos" options={OPTIONS} value={[]} renderValue={say} />);
    expect(trigger()).toHaveTextContent('');
    rerender(<MenuSelect multiple displayEmpty aria-label="Cargos" options={OPTIONS} value={[]} renderValue={say} />);
    expect(trigger()).toHaveTextContent('0 cargos');
  });

  it('draws renderValue\'s words for one option too', () => {
    render(<MenuSelect aria-label="Cargo" options={OPTIONS} value="caixa" renderValue={(value) => `Cargo: ${value}`} />);
    expect(trigger()).toHaveTextContent('Cargo: caixa');
  });
});

describe('MenuSelect (native): the open list', () => {
  const styleOf = (element: HTMLElement): CSSStyleDeclaration => window.getComputedStyle(element);

  it('ticks the chosen rows only, silently', () => {
    render(<MenuSelect multiple tickChosen aria-label="Cargos" options={OPTIONS} value={['gerente']} />);
    fireEvent.click(trigger());
    const tick = within(row('Gerente')).getByText('✓');
    expect(tick).toHaveAttribute('aria-hidden', 'true');
    expect(within(row('Caixa')).queryByText('✓')).not.toBeInTheDocument();
  });

  it('draws no tick unless asked', () => {
    render(<MenuSelect aria-label="Cargo" options={OPTIONS} value="gerente" />);
    fireEvent.click(trigger());
    expect(screen.queryByText('✓')).not.toBeInTheDocument();
  });

  it('draws rows a finger can press', () => {
    render(<MenuSelect touchRows aria-label="Cargo" options={OPTIONS} />);
    fireEvent.click(trigger());
    expect(styleOf(row('Caixa')).minHeight).toBe('44px');
  });

  it.each([
    [undefined, 704],
    [294, 294],
    [5000, 704],
  ])('caps the list at the room it has (maxHeight %s)', async (maxHeight, drawn) => {
    const layout = layOut({ width: 390, height: 800 }, { width: 300, height: 200 });
    render(<MenuSelect maxHeight={maxHeight} aria-label="Cargo" options={OPTIONS} />);
    fireEvent.click(trigger());
    await layout.settle();
    expect(screen.getByRole('listbox')).toHaveStyle({ maxHeight: `${drawn}px` });
    layout.undo();
  });

  it.each([
    ['bottom', { top: 540 }],
    ['top', { bottom: 500 }],
  ] as const)('opens on the side it is told (placement %s)', async (placement, at) => {
    const layout = layOut({ width: 390, height: 800 }, { width: 300, height: 200 });
    vi.spyOn(UIManager, 'measureInWindow').mockImplementation((_node, done) => done(20, 500, 300, 40));
    render(<MenuSelect placement={placement} dataTestId="s" options={OPTIONS} />);
    fireEvent.click(trigger());
    await layout.settle();
    expect(drawnAt(screen.getByTestId('s-select-list-paper'))).toMatchObject({ left: 20, ...at });
    layout.undo();
  });
});
