import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { Text, TextInput, View } from 'react-native';
import { expect, fn, userEvent, within } from 'storybook/test';

import { SettingsLayout } from './SettingsLayout.native';
import type { SettingsLayoutProps, SettingsNavGroup, SettingsNavItem } from './SettingsLayout.types.native';
import { Icon } from '../../../icons/Icon.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * The native settings layout, one story a shape. Each pins its shape with a
 * numeric breakpoint, so it is the same one whatever the window: native draws
 * only the navigation a width calls for, where the web mounts every one.
 */
const meta: Meta<typeof SettingsLayout> = {
  title: 'Layout/SettingsLayout/Native shapes',
  component: SettingsLayout,
  tags: ['test', 'component:SettingsLayout'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const ALWAYS_WIDE = 1;
const NEVER_WIDE = 100_000;

const groups: SettingsNavGroup[] = [
  {
    id: 'store',
    label: 'Sua loja',
    description: 'O que o cliente vê antes de comprar.',
    items: [
      { id: 'profile', label: 'Perfil e marca', icon: <Icon name="Home" size={20} />, status: 'ok', statusLabel: 'Ligado' },
      {
        id: 'contact',
        label: 'Telefone, endereço e canais de atendimento da loja',
        icon: <Icon name="Info" size={20} />,
        status: 'attention',
        statusText: 'Pendente',
        statusLabel: 'Pendente: falta o telefone',
      },
      { id: 'hours', label: 'Horários', status: 'new', statusLabel: 'Não visitado' },
    ],
  },
  {
    id: 'sales',
    label: 'Vendas',
    items: [
      { id: 'payments', label: 'Pagamentos', status: 'off', statusLabel: 'Desligado' },
      { id: 'domain', label: 'Domínio próprio', status: 'locked', statusLabel: 'Incluído no plano Pro' },
      { id: 'orders', label: 'Pedidos', inert: true },
    ],
  },
];
const items = groups.flatMap((group) => group.items);

/** A page in the theme's colour, holding the open section as a host does. */
function Host({ width, height, ...props }: SettingsLayoutProps & { width?: number; height?: number }): React.JSX.Element {
  const { palette } = useUiTheme();
  const [open, setOpen] = React.useState(props.activeItemId);
  const select = (id: string): void => {
    setOpen(id);
    props.onSelectItem?.(id);
  };
  return (
    <View style={{ backgroundColor: palette.background.default, padding: 16, width, height, maxWidth: '100%' }}>
      <SettingsLayout {...props} activeItemId={open} onSelectItem={select}>
        <Text style={{ color: palette.text.primary }}>{items.find(({ id }) => id === open)?.label ?? ''}</Text>
        <TextInput
          testID="demo-field"
          aria-label="Nome da loja"
          defaultValue="Padaria Sol"
          style={{ borderWidth: 1, borderColor: palette.divider, color: palette.text.primary, padding: 12, marginTop: 8 }}
        />
      </SettingsLayout>
    </View>
  );
}

const args = {
  title: 'Configuração',
  groups,
  activeItemId: 'profile',
  searchPlaceholder: 'Pesquisar configurações',
  children: null,
};
const drilldown = { navVariant: 'drilldown', indexHref: '/config', backLabel: 'Voltar' } as const;

/** The rail has its own column: ruled off, beside the panel. */
export const Wide: Story = {
  args: { ...args, railBreakpoint: ALWAYS_WIDE, onSelectItem: fn() },
  render: (props) => <Host {...props} />,
  play: async ({ canvasElement, args: { onSelectItem } }) => {
    const canvas = within(canvasElement);
    const [rail, panel] = [canvas.getByTestId('settings-rail'), canvas.getByTestId('settings-panel')];
    await expect(panel.getBoundingClientRect().left).toBeGreaterThanOrEqual(rail.getBoundingClientRect().right);
    await userEvent.click(canvas.getByRole('button', { name: 'Pagamentos Desligado' }));
    await expect(onSelectItem).toHaveBeenCalledWith('payments');
    await expect(canvas.getByTestId('settings-item-payments')).toHaveAttribute('aria-current', 'page');
  },
};

/** The same column as a card, for a small area read at a glance. */
export const WideCard: Story = {
  args: { ...args, railBreakpoint: ALWAYS_WIDE, railVariant: 'card', searchable: false },
  render: (props) => <Host {...props} />,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId('settings-rail').getBoundingClientRect().width).toBe(200);
  },
};

/** `fillHeight`: a rail longer than its box scrolls by itself, and the page stays. */
export const WideFillHeight: Story = {
  args: { ...args, railBreakpoint: ALWAYS_WIDE, fillHeight: true },
  render: (props) => <Host {...props} height={320} />,
  play: async ({ canvasElement }) => {
    const rail = within(canvasElement).getByTestId('settings-rail');
    await expect(rail.scrollHeight).toBeGreaterThan(rail.clientHeight);
    await expect(rail.getBoundingClientRect().height).toBeLessThanOrEqual(288);
  },
};

/** The narrow `switcher`: the rail folds behind the name of the open section, and folds again on a choice. */
export const NarrowSwitcher: Story = {
  args: { ...args, railBreakpoint: NEVER_WIDE },
  render: (props) => <Host {...props} width={320} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = canvas.getByRole('button', { name: 'Configuração' });
    await expect(toggle.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(canvas.getByRole('button', { name: 'Horários Não visitado' }));
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toHaveTextContent('Horários');
  },
};

/** The narrow `drilldown` at its index: the list is the page, in two columns where the window has room for them. */
export const NarrowIndex: Story = {
  args: { ...args, ...drilldown, activeItemId: undefined, railBreakpoint: NEVER_WIDE, atIndex: true },
  render: (props) => <Host {...props} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('demo-field')).not.toBeVisible();
    for (const { id } of items) {
      const row = canvas.getByTestId(`settings-item-${id}`);
      await expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
    }
  },
};

/** The narrow `drilldown` inside a section: the way back, the siblings' strip, then the panel. */
export const NarrowSection: Story = {
  args: { ...args, ...drilldown, railBreakpoint: NEVER_WIDE, sectionChips: items },
  render: (props) => <Host {...props} width={320} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('link', { name: 'Voltar' })).toHaveAttribute('href', '/config');
    await expect(canvas.getByTestId('settings-chip-profile')).toHaveAttribute('aria-current', 'page');
    await expect(canvas.getByTestId('demo-field')).toBeVisible();
  },
};

/** The same with a compact header: where you are beside the way back, its long words on two lines. */
export const NarrowSectionHeader: Story = {
  args: {
    ...args,
    ...drilldown,
    activeItemId: 'contact',
    railBreakpoint: NEVER_WIDE,
    sectionChips: items,
    sectionTitle: 'Telefone, endereço e canais de atendimento',
    sectionDescription: 'Como o cliente fala com a loja antes e depois da compra.',
  },
  render: (props) => <Host {...props} width={320} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const back = canvas.getByRole('link', { name: 'Voltar' }).getBoundingClientRect();
    await expect([back.width, back.height]).toEqual([44, 44]);
    await expect(canvas.getByRole('heading', { level: 2 })).toHaveTextContent('Telefone, endereço');
  },
};

const PENDING = ['Resumo do dia', 'Minha compra', 'Mesmo time', 'Como chegar', 'NOSSA MARCA', 'MINHA COMPRA'];
const waiting = (label: string, statusText: string, icon?: React.ReactNode): SettingsNavItem => ({
  id: `${label} ${statusText}`,
  label,
  icon,
  status: 'attention',
  statusText,
  statusLabel: statusText,
});
const worded = [
  ...PENDING.map((label) => waiting(label, 'Pendente')),
  waiting('Compras e vendas', 'Pending'),
  waiting('Telefone', 'Precisa de atenção', <Icon name="Info" size={20} />),
];
/** The 200px card has no room for the first word of the last one; the 300px column has. */
const rails = {
  card: worded,
  column: [...worded, waiting('Compartilhamento e links', 'Pendente', <Icon name="Info" size={20} />)],
};
const wordedGroups = (rail: keyof typeof rails): SettingsNavGroup[] => [
  { id: 'worded', label: 'Sua loja', description: 'O que o cliente vê antes de comprar.', items: rails[rail] },
];

/** The words of a text that the browser drew on more than one line. */
function brokenWords(element: HTMLElement): string[] {
  const text = element.firstChild!;
  return [...(text.textContent ?? '').matchAll(/\S+/g)].flatMap(({ 0: word, index }) => {
    const range = document.createRange();
    range.setStart(text, index);
    range.setEnd(text, index + word.length);
    return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size > 1 ? [word] : [];
  });
}

/** The visible status word takes its own line before it breaks the label beside it, in the card and in the column. */
export const StatusWordBesideLabel: Story = {
  args: { ...args, activeItemId: undefined, railBreakpoint: ALWAYS_WIDE, searchable: false },
  render: (props) => (
    <>
      <Host {...props} groups={wordedGroups('card')} railVariant="card" testIdPrefix="card" />
      <Host {...props} groups={wordedGroups('column')} testIdPrefix="column" />
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const parts = (rail: keyof typeof rails, { id, label }: SettingsNavItem): HTMLElement[] => [
      within(canvas.getByTestId(`${rail}-item-${id}`)).getByText(String(label)),
      canvas.getByTestId(`${rail}-status-text-${id}`),
    ];
    const texts = (['card', 'column'] as const).flatMap((rail) => rails[rail].flatMap((item) => parts(rail, item)));
    await expect(texts.flatMap(brokenWords)).toEqual([]);
    const cut = texts.filter((text) => text.scrollHeight > text.clientHeight + 1 || text.scrollWidth > text.clientWidth + 1);
    await expect(cut.map((text) => text.textContent)).toEqual([]);

    const [label, word] = parts('card', worded[0]!).map((text) => text.getBoundingClientRect());
    await expect(word!.top).toBeGreaterThanOrEqual(label!.bottom);
    const [short, beside] = parts('column', worded[0]!).map((text) => text.getBoundingClientRect());
    await expect(beside!.top).toBeLessThan(short!.bottom);
  },
};
