import { fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { MenuSelect } from '../menu';
import { OpensAbove } from '../MenuSelect.stories';
import { listMenuProps } from '../Select.list';

import { RAISED_POPUP } from '../../../../utils/raised-paper';

/** What `MenuSelect` lets a screen say of its open list, on the web. */
const OPTIONS = [
  { value: 'a', label: 'Caixa' },
  { value: 'b', label: 'Gerente' },
];

const open = (): HTMLElement => {
  fireEvent.mouseDown(screen.getByRole('combobox'));
  return screen.getByRole('listbox');
};

/** The rule in the page's style sheets, for jsdom computes no pseudo-element. */
const sheets = (): string =>
  [...document.querySelectorAll('style')].map((tag) => [...(tag.sheet?.cssRules ?? [])].map((rule) => rule.cssText).join('\n') + tag.textContent).join('\n');

describe('MenuSelect: its open list', () => {
  it('hands the menu what it always did when nothing is said of the list', () => {
    const sx = { color: 'red' };
    const menu = listMenuProps({ sx: [...RAISED_POPUP, sx], id: 'm' });
    expect(Object.keys(menu).sort()).toEqual(['id', 'sx']);
    // Nothing said is an empty part; a part may also be a function of the theme.
    const said = (menu.sx as object[]).filter((part) => typeof part === 'function' || Object.keys(part).length > 0);
    expect(said).toEqual([...RAISED_POPUP, sx]);
  });

  it('caps the list, and never past the room the window leaves it', () => {
    render(<MenuSelect aria-label="Cargo" options={OPTIONS} value="a" maxHeight={294} />);
    open();
    expect(sheets()).toContain('min(18.375rem, calc(100% - 6rem))');
  });

  it('draws rows a finger can press, and lets a long option wrap', () => {
    render(<MenuSelect aria-label="Cargo" options={OPTIONS} value="a" touchRows />);
    const row = within(open()).getByRole('option', { name: 'Gerente' });
    expect(row).toHaveStyle({ minHeight: '2.75rem', whiteSpace: 'normal' });
  });

  it('ticks every chosen row, with no word added to its name', () => {
    render(<MenuSelect aria-label="Cargos" options={OPTIONS} multiple value={['a', 'b']} tickChosen />);
    const list = open();
    expect(within(list).getByRole('option', { name: 'Caixa', selected: true })).toBeInTheDocument();
    expect(within(list).getByRole('option', { name: 'Gerente', selected: true })).toBeInTheDocument();
    expect(sheets()).toMatch(/Mui-selected::after\s*\{[^}]*✓/);
  });

  it('opens over the field with placement="top", and the caller\'s own MenuProps still win', () => {
    expect(listMenuProps(undefined, undefined, { placement: 'top' })).toMatchObject({
      anchorOrigin: { vertical: 'top', horizontal: 'left' },
      transformOrigin: { vertical: 'bottom', horizontal: 'left' },
    });
    expect(listMenuProps(undefined, undefined, { placement: 'bottom' })).not.toHaveProperty('anchorOrigin');
    const own = { vertical: 'center', horizontal: 'right' } as const;
    expect(listMenuProps({ anchorOrigin: own }, undefined, { placement: 'top' }).anchorOrigin).toBe(own);
  });

  it('keeps the list\'s props off the page', () => {
    const complaint = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { container } = render(
      <MenuSelect aria-label="Cargo" options={OPTIONS} value="a" maxHeight={200} placement="top" tickChosen touchRows />,
    );
    expect(container.innerHTML).not.toMatch(/maxheight|placement|tickchosen|touchrows/i);
    expect(complaint).not.toHaveBeenCalled();
    complaint.mockRestore();
  });

  it('keeps the choice in the story whose list opens above', () => {
    render(<>{OpensAbove.render?.({ options: [] }, {} as never)}</>);
    expect(screen.getByRole('combobox')).toHaveTextContent('Segunda-feira');
    fireEvent.click(within(open()).getByRole('option', { name: 'Terça-feira' }));
    expect(screen.getByRole('combobox', { hidden: true })).toHaveTextContent('Terça-feira');
  });
});
