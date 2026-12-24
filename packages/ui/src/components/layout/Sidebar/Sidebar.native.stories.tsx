import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader } from './Sidebar.native';
import type { SidebarProps } from './Sidebar.types.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** The native sidebar in the parents a phone or a tablet gives it. */
const meta: Meta<typeof Sidebar> = {
  title: 'Layout/Sidebar/Native',
  component: Sidebar,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:Sidebar'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const ITEMS = ['Pedidos', 'Cardápio', 'Clientes', 'Configurações da loja e formas de pagamento aceitas na entrega', 'Relatórios'];
const MANY = Array.from({ length: 40 }, (_, index) => `Categoria ${index + 1}`);

function Label({ children }: { children: string }): React.JSX.Element {
  return <Text style={{ color: useUiTheme().palette.text.primary, fontSize: 16 }}>{children}</Text>;
}

/** The surface a sidebar stands on, painted in the theme's own ground. */
function Page({ height, children }: { height: number; children: React.ReactNode }): React.JSX.Element {
  const { palette } = useUiTheme();
  return (
    <View testID="page" style={{ height, flexDirection: 'row', backgroundColor: palette.background.default }}>
      {children}
    </View>
  );
}

function Menu({ items = ITEMS, ...props }: Partial<SidebarProps> & { items?: string[] }): React.JSX.Element {
  return (
    <Sidebar role="navigation" aria-label="Menu da loja" {...props}>
      <SidebarHeader>
        <Label>Padaria e Confeitaria Nossa Senhora da Conceição</Label>
      </SidebarHeader>
      <SidebarContent>
        {items.map((item) => (
          <Pressable key={item} role="button" style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 8 }}>
            <Label>{item}</Label>
          </Pressable>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <Label>Sair da conta</Label>
      </SidebarFooter>
    </Sidebar>
  );
}

/** The page's own text, as wide and as tall as the room it is given. */
function Orders(): React.JSX.Element {
  return (
    <View style={{ flex: 1, overflow: 'hidden', padding: 16 }}>
      <Label>{'Pedido em preparo, com entrega prevista para as 19h30. '.repeat(40)}</Label>
    </View>
  );
}

const boxOf = (element: HTMLElement): DOMRect => element.getBoundingClientRect();

/** The sidebar is as tall as its parent, with the footer at its end, inside a border of at most 1px. */
async function fillsItsPage(canvasElement: HTMLElement): Promise<void> {
  const canvas = within(canvasElement);
  const page = boxOf(canvas.getByTestId('page'));
  await expect(boxOf(canvas.getByTestId('sidebar')).height).toBeCloseTo(page.height, 0);
  const gap = page.bottom - boxOf(canvas.getByTestId('sidebar-footer')).bottom;
  await expect(gap).toBeGreaterThan(-0.5);
  await expect(gap).toBeLessThan(1.5);
}

export const InAFixedHeight: Story = {
  render: () => (
    <Page height={420}>
      <Menu />
    </Page>
  ),
  play: ({ canvasElement }) => fillsItsPage(canvasElement),
};

function ScreenHost(): React.JSX.Element {
  return (
    <Page height={useWindowDimensions().height}>
      <Menu />
    </Page>
  );
}

export const FillingTheScreen: Story = {
  render: () => <ScreenHost />,
  play: ({ canvasElement }) => fillsItsPage(canvasElement),
};

/** Content longer than the height: it scrolls, and the header and the footer stay. */
export const LongContent: Story = {
  render: () => (
    <Page height={420}>
      <Menu items={MANY} />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await fillsItsPage(canvasElement);
    const content = within(canvasElement).getByTestId('sidebar-content');
    await expect(content.scrollHeight).toBeGreaterThan(content.clientHeight);
    content.scrollTop = content.scrollHeight;
    await fillsItsPage(canvasElement);
  },
};

/** On the right, the line parts the sidebar from the content on its left. */
export const RightPositioned: Story = {
  render: () => (
    <Page height={420}>
      <Orders />
      <Menu position="right" />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await fillsItsPage(canvasElement);
    const { borderLeftWidth, borderRightWidth } = getComputedStyle(within(canvasElement).getByTestId('sidebar'));
    await expect([borderLeftWidth, borderRightWidth]).toEqual(['1px', '0px']);
  },
};

/** Over a page full of text, which must not show through. */
export const Floating: Story = {
  render: () => (
    <Page height={420}>
      <Orders />
      <Menu variant="floating" position="right" />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [page, sidebar] = [boxOf(canvas.getByTestId('page')), boxOf(canvas.getByTestId('sidebar'))];
    await expect(sidebar.top - page.top).toBeCloseTo(16, 0);
    await expect(page.bottom - sidebar.bottom).toBeCloseTo(16, 0);
    await expect(page.right - sidebar.right).toBeCloseTo(16, 0);
    await expect(getComputedStyle(canvas.getByTestId('sidebar')).backgroundColor).toMatch(/^rgb\(/);
  },
};

export const Glass: Story = {
  render: () => (
    <Page height={420}>
      <Menu variant="glass" />
    </Page>
  ),
  play: ({ canvasElement }) => fillsItsPage(canvasElement),
};

function CollapsibleHost(): React.JSX.Element {
  const [open, setOpen] = React.useState(true);
  return (
    <Page height={420}>
      <Sidebar variant="collapsible" open={open}>
        <SidebarHeader>
          <Pressable role="button" aria-expanded={open} aria-label="Menu" onPress={() => setOpen(!open)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Label>{open ? 'Recolher' : '>'}</Label>
          </Pressable>
        </SidebarHeader>
      </Sidebar>
    </Page>
  );
}

export const Collapsible: Story = {
  render: () => <CollapsibleHost />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const sidebar = canvas.getByTestId('sidebar');
    await expect(boxOf(sidebar).width).toBe(280);
    await userEvent.click(canvas.getByRole('button', { name: 'Menu' }));
    await waitFor(() => expect(boxOf(sidebar).width).toBe(64));
    await userEvent.click(canvas.getByRole('button', { name: 'Menu' }));
    await waitFor(() => expect(boxOf(sidebar).width).toBe(280));
  },
};

function GoneHost(): React.JSX.Element {
  const [open, setOpen] = React.useState(true);
  return (
    <Page height={420}>
      <Pressable role="button" aria-expanded={open} aria-label="Menu" onPress={() => setOpen(!open)} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Label>Menu</Label>
      </Pressable>
      <Sidebar variant="collapsible" open={open} collapsedWidth={0}>
        <SidebarContent>
          <Pressable role="link" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Label>Pedidos</Label>
          </Pressable>
        </SidebarContent>
      </Sidebar>
    </Page>
  );
}

/** Collapsed to nothing: Tab and a screen reader find no link until it opens again. */
export const CollapsedToNothing: Story = {
  render: () => <GoneHost />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const menu = canvas.getByRole('button', { name: 'Menu' });
    await userEvent.click(menu);
    await waitFor(() => expect(canvas.queryByRole('link')).toBeNull());
    await userEvent.tab();
    await expect(canvas.getByTestId('sidebar').contains(document.activeElement)).toBe(false);
    await userEvent.click(menu);
    await waitFor(() => expect(boxOf(canvas.getByTestId('sidebar')).width).toBe(280));
    await userEvent.tab();
    await expect(canvas.getByRole('link', { name: 'Pedidos' })).toHaveFocus();
  },
};
