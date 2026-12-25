import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CardKebab } from './CardKebab.native';
import { DropdownMenu } from './DropdownMenu.native';
import type { DropdownMenuItem } from './DropdownMenu.types.native';
import { Button } from '../../form/Button/Button.native';
import { pressWithMouse } from '../../../__tests__/press.native';

const items = (spies: { rename?: () => void; gone?: () => void } = {}): DropdownMenuItem[] => [
  { id: 'rename', label: 'Rename', onClick: spies.rename, dataTestId: 'm-rename' },
  { id: 'd', label: '', type: 'divider' },
  { id: 'h', label: 'Move', type: 'header' },
  { id: 'off', label: 'Current', disabled: true, dataTestId: 'm-off' },
  { id: 'gone', label: 'Disconnect', onClick: spies.gone, color: 'danger' },
];

const open = async (): Promise<void> => {
  fireEvent.click(screen.getByRole('button', { name: 'More' }));
  await waitFor(() => expect(screen.getByRole('menu')).toBeTruthy());
};

describe('DropdownMenu (native)', () => {
  it('opens a menu of menuitems from its trigger and runs the pressed one, then closes', async () => {
    const rename = vi.fn();
    const onClose = vi.fn();
    render(<DropdownMenu items={items({ rename })} onClose={onClose} trigger={<Button aria-label="More">⋮</Button>} />);
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await open();
    expect(screen.getAllByRole('menuitem').map((el) => el.getAttribute('aria-label'))).toEqual(['Rename', 'Current', 'Disconnect']);
    expect(screen.getByRole('heading', { name: 'Move' })).toBeTruthy();
    fireEvent.click(screen.getByTestId('m-rename'));
    expect(rename).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  });

  it('wraps a shortcut that does not fit under its label, before the chevron, in a row that keeps its vertical room', async () => {
    const list: DropdownMenuItem[] = [{ id: 'a', label: 'Export', shortcut: 'Ctrl+Shift+E', dataTestId: 'm-a', children: [{ id: 'b', label: 'B' }] }];
    render(<DropdownMenu items={list} trigger={<Button aria-label="More">⋮</Button>} />);
    await open();
    const words = screen.getByText('Ctrl+Shift+E').parentElement as Element;
    expect(words).toHaveTextContent(/^ExportCtrl\+Shift\+E$/);
    expect(getComputedStyle(words).flexWrap).toBe('wrap');
    expect(screen.getByText('›').parentElement).toBe(screen.getByTestId('m-a'));
    expect(getComputedStyle(screen.getByTestId('m-a')).paddingTop).toBe('6px');
  });

  it('announces a checkable item as a menuitemcheckbox with its state, and a plain one as a menuitem', async () => {
    const checkable: DropdownMenuItem[] = [
      { id: 'on', label: 'Shown', checked: true },
      { id: 'off', label: 'Hidden', checked: false },
      { id: 'plain', label: 'Plain' },
    ];
    render(<DropdownMenu items={checkable} trigger={<Button aria-label="More">⋮</Button>} />);
    await open();
    expect(screen.getByRole('menuitemcheckbox', { name: 'Shown' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('menuitemcheckbox', { name: 'Hidden' })).toHaveAttribute('aria-checked', 'false');
    const plain = screen.getByRole('menuitem', { name: 'Plain' });
    expect(plain).not.toHaveAttribute('aria-checked');
  });

  it('announces a disabled item and does nothing when it is pressed', async () => {
    render(<DropdownMenu items={items()} trigger={<Button aria-label="More">⋮</Button>} />);
    await open();
    const off = screen.getByTestId('m-off');
    expect(off).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(off);
    expect(screen.getByRole('menu')).toBeTruthy();
  });

  it('closes on the backdrop and on Escape', async () => {
    const onClose = vi.fn();
    render(<DropdownMenu items={items()} onClose={onClose} trigger={<Button aria-label="More">⋮</Button>} />);
    await open();
    pressWithMouse(screen.getByTestId('dropdown-menu-backdrop'));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await open();
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('stays open when closeOnItemClick is off', async () => {
    const gone = vi.fn();
    render(<DropdownMenu closeOnItemClick={false} items={items({ gone })} trigger={<Button aria-label="More">⋮</Button>} />);
    await open();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Disconnect' }));
    expect(gone).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('menu')).toBeTruthy();
  });

  it('descends into a submenu and comes back', async () => {
    const leaf = vi.fn();
    const nested: DropdownMenuItem[] = [
      { id: 'more', label: 'More options', children: [{ id: 'leaf', label: 'Leaf', onClick: leaf }] },
    ];
    render(<DropdownMenu items={nested} trigger={<Button aria-label="More">⋮</Button>} />);
    await open();
    fireEvent.click(screen.getByRole('menuitem', { name: 'More options' }));
    expect(screen.getByRole('menuitem', { name: 'Leaf' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: '‹ More options' }));
    expect(screen.getByRole('menuitem', { name: 'More options' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: 'More options' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Leaf' }));
    expect(leaf).toHaveBeenCalledTimes(1);
  });

  it('follows a controlled open prop and leaves toggling to the caller', async () => {
    const onClose = vi.fn();
    render(<DropdownMenu open items={items()} onClose={onClose} trigger={<Button aria-label="More">⋮</Button>} />);
    await waitFor(() => expect(screen.getByRole('menu')).toBeTruthy());
    pressWithMouse(screen.getByTestId('dropdown-menu-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('menu')).toBeTruthy();
  });
});

describe('DropdownMenu (native) press and parent handlers', () => {
  // Restored after EVERY test, so a failing assertion cannot leave console.error silenced.
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('opens once per trigger press: onOpen is called once and the menu stays open', async () => {
    const onOpen = vi.fn();
    render(<DropdownMenu items={items()} onOpen={onOpen} trigger={<Button aria-label="More">⋮</Button>} />);
    await open();
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('menu')).toBeTruthy();
  });

  it('opens once per press for a trigger that is not an element too, with no text-outside-Text warning', async () => {
    // react-native-web only warns where a device throws, so the warning is the failure.
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onOpen = vi.fn();
    render(<DropdownMenu items={items()} onOpen={onOpen} trigger="Open it" />);
    expect(error).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Open it' }));
    await waitFor(() => expect(screen.getByRole('menu')).toBeTruthy());
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it('draws a string icon inside a Text too', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<DropdownMenu items={[{ id: 'a', label: 'Add', icon: '+' }]} trigger={<Button aria-label="More">⋮</Button>} />);
    await open();
    expect(screen.getByText('+')).toBeTruthy();
    expect(error).not.toHaveBeenCalled();
  });

  it('draws a string component item inside a Text too', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<DropdownMenu items={[{ id: 'c', label: '', component: 'Plain note' }]} trigger={<Button aria-label="More">⋮</Button>} />);
    await open();
    expect(screen.getByText('Plain note')).toBeTruthy();
    expect(error).not.toHaveBeenCalled();
  });

  it('closes through the backdrop after one open, calling onClose once', async () => {
    const onClose = vi.fn();
    render(<DropdownMenu items={items()} onClose={onClose} trigger={<Button aria-label="More">⋮</Button>} />);
    await open();
    pressWithMouse(screen.getByTestId('dropdown-menu-backdrop'));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('runs a parent item onClick before it opens its submenu, as the web does', async () => {
    const parent = vi.fn();
    const nested: DropdownMenuItem[] = [{ id: 'p', label: 'Parent', onClick: parent, children: [{ id: 'c', label: 'Child' }] }];
    render(<DropdownMenu items={nested} trigger={<Button aria-label="More">⋮</Button>} />);
    await open();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Parent' }));
    expect(parent).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('menuitem', { name: 'Child' })).toBeTruthy();
    expect(screen.getByRole('menu')).toBeTruthy();
  });
});

describe('DropdownMenu (native) trigger kinds', () => {
  // Triggers that read only one of the two handlers: `onPress` is what a device's pressables call.
  const PressOnly = ({ onPress }: { onPress?: () => void }): React.JSX.Element => (
    <button type="button" aria-label="More" onClick={onPress}>
      ⋮
    </button>
  );
  const ClickOnly = ({ onClick }: { onClick?: () => void }): React.JSX.Element => (
    <button type="button" aria-label="More" onClick={onClick}>
      ⋮
    </button>
  );

  it('opens from a trigger that reads only onPress, once', async () => {
    const onOpen = vi.fn();
    render(<DropdownMenu items={items()} onOpen={onOpen} trigger={<PressOnly />} />);
    await open();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('opens from a trigger that reads only onClick, once', async () => {
    const onOpen = vi.fn();
    render(<DropdownMenu items={items()} onOpen={onOpen} trigger={<ClickOnly />} />);
    await open();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('opens again on a later press after closing', async () => {
    const onOpen = vi.fn();
    render(<DropdownMenu items={items()} onOpen={onOpen} trigger={<PressOnly />} />);
    await open();
    pressWithMouse(screen.getByTestId('dropdown-menu-backdrop'));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await open();
    expect(onOpen).toHaveBeenCalledTimes(2);
  });
});

describe('CardKebab (native)', () => {
  it('is a trigger named by menuLabel that opens its items', async () => {
    const rename = vi.fn();
    render(<CardKebab menuLabel="More" dataTestId="kebab" items={items({ rename })} />);
    expect(screen.getByTestId('kebab')).toBeTruthy();
    await open();
    fireEvent.click(screen.getByTestId('m-rename'));
    expect(rename).toHaveBeenCalledTimes(1);
  });

  it('tapSize draws the trigger as a square of that many px with no padding', () => {
    render(<CardKebab menuLabel="More" dataTestId="kebab" tapSize={40} items={items()} />);
    expect(screen.getByTestId('kebab')).toHaveStyle({ width: '40px', height: '40px', paddingLeft: '0px', paddingTop: '0px' });
  });
});
