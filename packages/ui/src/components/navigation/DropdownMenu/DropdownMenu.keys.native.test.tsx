import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { DropdownMenu } from './DropdownMenu.native';
import type { DropdownMenuItem } from './DropdownMenu.types.native';
import { Button } from '../../form/Button/Button.native';

/** Two enabled rows around a divider, a header and a disabled row, as a column menu has. */
const items: DropdownMenuItem[] = [
  { id: 'rename', label: 'Rename' },
  { id: 'd', label: '', type: 'divider' },
  { id: 'h', label: 'Move', type: 'header' },
  { id: 'off', label: 'Current', disabled: true },
  { id: 'copy', label: 'Copy' },
  { id: 'gone', label: 'Disconnect', color: 'danger' },
];

const open = async (list: DropdownMenuItem[]): Promise<void> => {
  render(<DropdownMenu items={list} trigger={<Button aria-label="More">⋮</Button>} />);
  fireEvent.click(screen.getByRole('button', { name: 'More' }));
  await waitFor(() => expect(screen.getByRole('menu')).toBeTruthy());
};

/** Presses a key where the focus is, and names the item that holds it after. */
const press = (key: string): string | null => {
  fireEvent.keyDown(document.activeElement ?? document.body, { key });
  return document.activeElement?.getAttribute('aria-label') ?? null;
};

describe('DropdownMenu (native), the keyboard inside the menu', () => {
  it('moves down and up through the enabled items, round the ends, skipping the disabled one', async () => {
    await open(items);
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveFocus());
    expect(press('ArrowDown')).toBe('Copy');
    expect(press('ArrowDown')).toBe('Disconnect');
    expect(press('ArrowDown')).toBe('Rename');
    expect(press('ArrowUp')).toBe('Disconnect');
    expect(press('ArrowUp')).toBe('Copy');
    expect(press('ArrowUp')).toBe('Rename');
  });

  it('goes to the last item on End and the first on Home', async () => {
    await open(items);
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveFocus());
    expect(press('End')).toBe('Disconnect');
    expect(press('Home')).toBe('Rename');
  });

  it('keeps the arrow from scrolling the page, and leaves other keys alone', async () => {
    await open(items);
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveFocus());
    expect(fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Rename' }), { key: 'ArrowDown' })).toBe(false);
    const copy = screen.getByRole('menuitem', { name: 'Copy' });
    await waitFor(() => expect(copy).toHaveFocus());
    expect(fireEvent.keyDown(copy, { key: 'a' })).toBe(true);
    await waitFor(() => expect(copy).toHaveFocus());
  });

  it('moves from the selected item it opened on, and through a submenu with its way back', async () => {
    const nested: DropdownMenuItem[] = [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B', selected: true },
      { id: 'more', label: 'More', children: [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y', disabled: true }, { id: 'z', label: 'Z' }] },
    ];
    await open(nested);
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'B' })).toHaveFocus());
    expect(press('ArrowDown')).toBe('More');
    fireEvent.click(screen.getByRole('menuitem', { name: 'More' }));
    await waitFor(() => expect(screen.getByRole('menuitem', { name: '‹ More' })).toHaveFocus());
    expect(press('ArrowDown')).toBe('X');
    expect(press('ArrowDown')).toBe('Z');
    expect(press('ArrowDown')).toBe('‹ More');
  });

  it('leaves the keys pressed in a custom node to that node', async () => {
    const withNode: DropdownMenuItem[] = [
      { id: 'extra', label: 'Extra', component: <Button aria-label="Extra">Extra</Button> },
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ];
    await open(withNode);
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'A' })).toHaveFocus());
    const node = screen.getByRole('button', { name: 'Extra' });
    expect(fireEvent.keyDown(node, { key: 'End' })).toBe(true);
    expect(fireEvent.keyDown(node, { key: 'ArrowUp' })).toBe(true);
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'A' })).toHaveFocus());
  });

  it('lets a key held with Ctrl, Alt or Meta through, as the web menu does', async () => {
    await open(items);
    const rename = screen.getByRole('menuitem', { name: 'Rename' });
    await waitFor(() => expect(rename).toHaveFocus());
    for (const modifier of ['ctrlKey', 'altKey', 'metaKey'] as const) {
      for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
        expect(fireEvent.keyDown(rename, { key, [modifier]: true }), `${modifier}+${key}`).toBe(true);
        await waitFor(() => expect(rename).toHaveFocus());
      }
    }
  });
});
