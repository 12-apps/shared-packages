import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { Tabs } from './Tabs.native';
import type { TabItem, TabsProps } from './Tabs.types.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * The native strip as the menu uses it, at a phone's width: pills and underline
 * that swipe, counts, long pt-BR labels, and the states a host sets.
 */
const meta: Meta<typeof Tabs> = {
  title: 'Navigation/Tabs/Native',
  component: Tabs,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:Tabs'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const styles = StyleSheet.create({
  page: { padding: 16, gap: 20, minHeight: 844 },
  title: { fontSize: 12 },
});

const CATEGORIES: TabItem[] = ['Entradas', 'Pratos principais', 'Massas', 'Bebidas', 'Sobremesas', 'Vinhos'].map((label) => ({
  id: label.toLowerCase(),
  label,
  content: null,
}));

const COUNTED: TabItem[] = [
  { id: 'itens', label: 'Itens', count: { value: 2 }, content: 'Dois itens no pedido.' },
  { id: 'pagamento', label: 'Pagamento', count: { value: '!', tone: 'warning' }, content: 'Falta receber.' },
  { id: 'conversa', label: 'Conversa', count: { value: 3, tone: 'danger' }, content: 'Três mensagens novas.' },
];

function Strip({ start, ...props }: Omit<TabsProps, 'value' | 'closeTabLabel' | 'onChange'> & { start: string | false; onChange?: TabsProps['onChange'] }): React.JSX.Element {
  const [value, setValue] = React.useState(start);
  return (
    <Tabs
      closeTabLabel="Fechar aba"
      {...props}
      value={value}
      onChange={(event, id) => {
        props.onChange?.(event, id);
        setValue(id);
      }}
    />
  );
}

function Page({ children }: { children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  return <View style={[styles.page, { backgroundColor: theme.palette.background.default }]}>{children}</View>;
}

function Case({ title, children }: { title: string; children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View>
      <Text style={[styles.title, { color: theme.palette.text.secondary, fontFamily: theme.typography.fontFamily }]}>{title}</Text>
      {children}
    </View>
  );
}

/** Six categories in a phone's width: the selected one, past the edge, is brought into view. */
export const MenuStrips: Story = {
  render: () => (
    <Page>
      <Case title="pills, compact">
        <Strip start="sobremesas" items={CATEGORIES} variant="pills" density="compact" scrollable dataTestId="pills" />
      </Case>
      <Case title="underline, compact">
        <Strip start="sobremesas" items={CATEGORIES} variant="underline" density="compact" scrollable dataTestId="underline" />
      </Case>
      <Case title="pills, none selected">
        <Strip start={false} items={CATEGORIES} variant="pills" density="compact" scrollable dataTestId="none" />
      </Case>
      <Case title="pills, normal density">
        <Strip start="massas" items={CATEGORIES} variant="pills" scrollable dataTestId="normal" />
      </Case>
      <Case title="underline, normal density">
        <Strip start="massas" items={CATEGORIES} variant="underline" scrollable dataTestId="normal-underline" />
      </Case>
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const inView = (list: HTMLElement, tab: HTMLElement): boolean => {
      const outer = list.getBoundingClientRect();
      const inner = tab.getBoundingClientRect();
      return inner.left >= outer.left - 1 && inner.right <= outer.right + 1;
    };
    for (const id of ['pills', 'underline']) {
      const list = await canvas.findByTestId(`${id}-list`);
      const selected = within(list).getByRole('tab', { name: 'Sobremesas' });
      await waitFor(() => expect(inView(list, selected)).toBe(true));
      await expect(selected.getBoundingClientRect().height).toBe(30);
    }
    const none = canvas.getByTestId('none-list');
    await expect(within(none).queryByRole('tab', { selected: true })).toBeNull();
    await userEvent.click(within(none).getByRole('tab', { name: 'Entradas' }));
    await expect(within(none).getByRole('tab', { name: 'Entradas' })).toHaveAttribute('aria-selected', 'true');

    // Going back to the first category scrolls the strip back to it.
    const list = canvas.getByTestId('pills-list');
    const first = within(list).getByRole('tab', { name: 'Entradas' });
    first.click();
    await waitFor(() => expect(inView(list, first)).toBe(true));
    within(list).getByRole('tab', { name: 'Sobremesas' }).click();
    await waitFor(() => expect(inView(list, within(list).getByRole('tab', { name: 'Sobremesas' }))).toBe(true));
  },
};

const onClose = fn();

/** Counts, badges, long labels and every state, on the four variants. */
export const VariantsAndStates: Story = {
  render: () => (
    <Page>
      <Case title="underline, counts">
        <Strip start="itens" items={COUNTED} variant="underline" scrollable dataTestId="counts" />
      </Case>
      <Case title="default, long labels wrap">
        <Strip
          start="a"
          dataTestId="long"
          items={[
            { id: 'a', label: 'Configurações de notificação', content: 'Textos longos quebram a linha.' },
            { id: 'b', label: 'Histórico de pagamentos', content: 'b' },
          ]}
        />
      </Case>
      <Case title="enclosed, badge and disabled">
        <Strip
          start="a"
          variant="enclosed"
          dataTestId="enclosed"
          items={[
            { id: 'a', label: 'Aberta', badge: 5, content: 'Painel aberto.' },
            { id: 'b', label: 'Fechada', content: 'b' },
            { id: 'c', label: 'Desligada', disabled: true, content: 'c' },
          ]}
        />
      </Case>
      <Case title="pills, closable">
        <Strip
          start="a"
          variant="pills"
          dataTestId="closable"
          onTabClose={onClose}
          items={[
            { id: 'a', label: 'Mesa 1', content: 'Mesa 1' },
            { id: 'b', label: 'Mesa 2', closable: true, content: 'Mesa 2' },
          ]}
        />
      </Case>
      <Case title="pills, counts, loading text">
        <Strip start="pagamento" items={COUNTED} variant="pills" scrollable loading loadingComponent="Carregando" dataTestId="pill-counts" />
      </Case>
      <Case title="strip disabled">
        <Strip start="itens" items={COUNTED} disabled scrollable dataTestId="off" />
      </Case>
      <Case title="vertical, loading">
        <Strip start="itens" items={COUNTED} orientation="vertical" loading dataTestId="vertical" />
      </Case>
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    onClose.mockClear();
    const counts = within(await canvas.findByTestId('counts'));
    await userEvent.click(counts.getByRole('tab', { name: 'Pagamento !' }));
    await expect(counts.getByRole('tabpanel')).toHaveTextContent('Falta receber.');
    await userEvent.keyboard('{ArrowRight}{Enter}');
    await expect(counts.getByRole('tabpanel')).toHaveTextContent('Três mensagens novas.');
    await userEvent.keyboard('{Home} ');
    await expect(counts.getByRole('tabpanel')).toHaveTextContent('Dois itens no pedido.');

    const long = canvas.getByTestId('long-list').getBoundingClientRect();
    for (const tab of within(canvas.getByTestId('long-list')).getAllByRole('tab')) {
      await expect(tab.getBoundingClientRect().right).toBeLessThanOrEqual(long.right + 1);
    }

    const close = canvas.getByRole('button', { name: 'Fechar aba' });
    await userEvent.click(close);
    close.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    await expect(onClose).toHaveBeenCalledTimes(3);
    await expect(canvas.getByRole('tab', { name: 'Mesa 1' })).toHaveAttribute('aria-selected', 'true');

    await expect(within(canvas.getByTestId('vertical')).getByRole('progressbar')).toBeInTheDocument();
  },
};
