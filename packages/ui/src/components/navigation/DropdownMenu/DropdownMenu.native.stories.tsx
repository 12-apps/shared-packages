import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { CardKebab } from './CardKebab.native';
import type { DropdownMenuItem } from './DropdownMenu.types.native';
import { Dialog, DialogActions, DialogContent } from '../../feedback/Dialog/index.native';
import { Button } from '../../form/Button/index.native';
import { Input } from '../../form/Input/index.native';

/**
 * The native menu through the row's ⋮ (`CardKebab`): rename, a heading with the
 * choices under it (the current one disabled), and a submenu that goes back.
 */
const meta: Meta<typeof CardKebab> = {
  title: 'Navigation/DropdownMenu/Native',
  component: CardKebab,
  parameters: { layout: 'centered' },
  tags: ['test', 'component:DropdownMenu'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const move = fn();
const items: DropdownMenuItem[] = [
  { id: 'rename', label: 'Rename', dataTestId: 'native-menu-rename', onClick: fn() },
  { id: 'move-heading', label: 'Move to', type: 'header' },
  { id: 'move-a', label: 'Panel A (current)', disabled: true },
  { id: 'move-b', label: 'Panel B', dataTestId: 'native-menu-move-b', onClick: move },
  { id: 'more', label: 'More', children: [{ id: 'leaf', label: 'Leaf', onClick: fn() }] },
];

export const RowMenu: Story = {
  args: { menuLabel: 'More actions', items, dataTestId: 'native-kebab' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('button', { name: 'More actions' }));
    const menu = await within(document.body).findByRole('menu');
    await expect(within(menu).getAllByRole('menuitem')).toHaveLength(4);
    await expect(within(menu).getByRole('menuitem', { name: 'Panel A (current)' })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'More' }));
    await userEvent.click(await within(menu).findByRole('menuitem', { name: /^‹ More/ }));
    await userEvent.click(await within(menu).findByTestId('native-menu-move-b'));
    await expect(move).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(document.querySelector('[role="menu"]')).toBeNull());
  },
};

/** `tapSize`: the ⋮ as a 40px square with no padding, the web's same prop. */
export const RowMenuTapSize: Story = {
  args: { menuLabel: 'More actions', items, dataTestId: 'native-kebab-square', tapSize: 40 },
  play: async ({ canvasElement }) => {
    const trigger = await within(canvasElement).findByRole('button', { name: 'More actions' });
    await expect(trigger).toHaveStyle({ width: '40px', height: '40px' });
  },
};

function RenameFromMenu(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  const close = (): void => setOpen(false);
  return (
    <>
      <CardKebab menuLabel="More actions" items={[{ id: 'rename', label: 'Rename', onClick: () => setOpen(true) }]} />
      <Dialog open={open} onClose={close} title="Rename the panel" dataTestId="native-menu-dialog">
        <DialogContent>
          <Input label="Name" fullWidth />
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Save</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

/** An item that opens a Dialog is gone once it closes, so the focus goes back to the menu's own trigger. */
export const DialogFromAnItem: Story = {
  args: { menuLabel: 'More actions', items: [] },
  render: () => <RenameFromMenu />,
  play: async ({ canvasElement }) => {
    const body = within(document.body);
    const trigger = await within(canvasElement).findByRole('button', { name: 'More actions' });
    await userEvent.click(trigger);
    await userEvent.click(await body.findByRole('menuitem', { name: 'Rename' }));
    const paper = await body.findByTestId('native-menu-dialog');
    await waitFor(() => expect(paper.contains(document.activeElement)).toBe(true));
    await userEvent.click(await body.findByRole('button', { name: 'Save' }));
    await waitFor(() => expect(body.queryAllByTestId('native-menu-dialog')).toHaveLength(0));
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
