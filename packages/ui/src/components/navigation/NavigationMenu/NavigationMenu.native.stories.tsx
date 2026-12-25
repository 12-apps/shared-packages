import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { NavigationMenu } from './NavigationMenu.native';
import type { NavigationMenuItem } from './NavigationMenu.types.native';
import { Icon } from '../../../icons/Icon.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

/**
 * What the native menu does beyond the shared stories (FUT-8970): a collapsed
 * rail that opens an entry's children beside it, a collapsed row with no icon,
 * the `mega` menu's `endContent` and `showDividers`, and `color`.
 */
const meta: Meta<typeof NavigationMenu> = {
  title: 'Navigation/NavigationMenu/Native',
  component: NavigationMenu,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:NavigationMenu'],
};

export default meta;
type Story = StoryObj<typeof NavigationMenu>;

const RAIL: NavigationMenuItem[] = [
  { id: 'home', label: 'Início', icon: <Icon name="Home" size={24} />, active: true },
  {
    id: 'stock',
    label: 'Estoque',
    icon: <Icon name="Settings" size={24} />,
    children: [
      { id: 'entries', label: 'Entradas' },
      { id: 'losses', label: 'Perdas' },
      { id: 'more', label: 'Mais', children: [{ id: 'transfers', label: 'Transferências' }] },
    ],
  },
];

const NO_ICONS: NavigationMenuItem[] = [
  { id: 'orders', label: 'Pedidos', active: true },
  { id: 'reports', label: 'Relatórios' },
  { id: 'team', label: 'equipe', children: [{ id: 'people', label: 'Pessoas' }] },
];

const SECTIONS: NavigationMenuItem[] = [
  {
    id: 'store',
    label: 'Loja',
    children: [
      { id: 'products', label: 'Produtos', description: 'O que você vende', active: true },
      { id: 'combos', label: 'Combos' },
      { id: 'categories', label: 'Categorias' },
    ],
  },
  { id: 'money', label: 'Dinheiro', children: [{ id: 'sales', label: 'Vendas' }, { id: 'till', label: 'Caixa' }] },
];

/** A rail as tall as a phone screen. */
function Rail({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <Box height={560} direction="row" gap={2} p={2}>
      {children}
    </Box>
  );
}

/** Press Estoque on the collapsed rail: its children open beside it; a press outside closes them. */
export const CollapsedWithChildren: Story = {
  render: () => (
    <Rail>
      <NavigationMenu items={RAIL} collapsible collapsed />
    </Rail>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(document.body);
    const stock = canvas.getByTestId('navigation-menu-item-stock');
    await expect(stock).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(stock);
    await expect(await body.findByRole('dialog', { name: 'Estoque' })).toBeInTheDocument();
    await expect(stock).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(body.getByTestId('navigation-menu-flyout-stock-backdrop'));
    await waitFor(() => expect(body.queryByTestId('navigation-menu-flyout-stock')).toBeNull());
  },
};

/** Collapsed rows with no icon show the first letter of their label, and are named by the whole label. */
export const CollapsedNoIcon: Story = {
  render: () => (
    <Rail>
      <NavigationMenu items={NO_ICONS} collapsed />
      <NavigationMenu items={NO_ICONS} />
    </Rail>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [collapsed] = canvas.getAllByTestId('navigation-menu-item-reports');
    await expect(collapsed).toHaveAccessibleName('Relatórios');
    await expect(within(collapsed!).getByText('R')).toBeInTheDocument();
  },
};

/** The mega menu with a rule between the items of each section and an end panel after them. */
export const MegaEndContentDividers: Story = {
  render: () => (
    <Box p={2}>
      <NavigationMenu
        variant="mega"
        items={SECTIONS}
        showDividers
        endContent={<Text>Ver todos os cadastros</Text>}
      />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Ver todos os cadastros')).toBeInTheDocument();
  },
};

/** The same menus in each `color`: primary is the look the menu always had. */
export const Colours: Story = {
  render: () => (
    <Box gap={3} p={2} scroll>
      {(['primary', 'secondary', 'neutral'] as const).map((color) => (
        <Box key={color} gap={1}>
          <Text>{color}</Text>
          <Box height={260} direction="row" gap={2}>
            <NavigationMenu items={RAIL} color={color} logo={<Text>Mercado</Text>} collapsible />
            <NavigationMenu items={RAIL} color={color} collapsed />
          </Box>
          <NavigationMenu variant="mega" items={SECTIONS} color={color} />
        </Box>
      ))}
    </Box>
  ),
};
