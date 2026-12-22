import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { CardKebab } from './CardKebab.native';
import type { DropdownMenuItem } from './DropdownMenu.types.native';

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
