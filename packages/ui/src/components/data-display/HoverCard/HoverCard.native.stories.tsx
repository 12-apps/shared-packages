import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { HoverCard } from './HoverCard.native';
import type { HoverCardProps } from './HoverCard.types.native';
import { Avatar } from '../Avatar/Avatar.native';
import { Button } from '../../form/Button/Button.native';
import { Checkbox } from '../../form/Checkbox/Checkbox.native';
import { Input } from '../../form/Input/Input.native';
import { NativeSelect } from '../../form/NativeSelect/NativeSelect.native';
import { Switch } from '../../form/Switch/Switch.native';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Text } from '../../typography/Text/Text.native';

/** The native hover card, which a press opens: its triggers, its looks, long text and the window's edges. */
const meta: Meta<typeof HoverCard> = {
  title: 'Cards/HoverCard/Native',
  component: HoverCard,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:HoverCard'],
};

export default meta;
type Story = StoryObj;

const LOADING = 'Carregando…';
const LONG =
  'A mesa pediu a conta duas vezes e ainda tem dois pedidos na cozinha. Confira com o garçom antes de fechar, porque o desconto combinado só vale para o que já foi servido.';

const body = () => within(document.body);
const open = async (id: string, canvasElement: HTMLElement): Promise<HTMLElement> => {
  await userEvent.click(within(canvasElement).getByTestId(`${id}-trigger`));
  const card = await body().findByTestId(id);
  // Placed: before that the panel is drawn out of sight.
  await waitFor(() => expect(card.getBoundingClientRect().top).toBeGreaterThan(0));
  return card;
};
const isInside = (card: HTMLElement): void => {
  const { left, right, top, bottom } = card.getBoundingClientRect();
  expect(left).toBeGreaterThanOrEqual(15);
  expect(top).toBeGreaterThanOrEqual(15);
  expect(right).toBeLessThanOrEqual(window.innerWidth - 15);
  expect(bottom).toBeLessThanOrEqual(window.innerHeight - 15);
};

function Orders(): React.JSX.Element {
  const [orders, setOrders] = React.useState(0);
  return (
    <Stack gap={1}>
      <Text>{`Pedidos: ${orders}`}</Text>
      <Button size="sm" onClick={() => setOrders(orders + 1)}>
        Lançar pedido
      </Button>
    </Stack>
  );
}

/** A button, a text and the content itself open the card; what is inside it answers its first press. */
export const Triggers: Story = {
  render: () => (
    <Box p={2}>
      <Stack gap={2}>
        <HoverCard testID="mesa" loadingText={LOADING} title="Mesa 4" trigger={<Button>Mesa 4</Button>}>
          <Orders />
        </HoverCard>
        <HoverCard testID="text" loadingText={LOADING} title="Mesa 5" trigger={<Text>Mesa 5, livre</Text>}>
          Sem pedidos em aberto
        </HoverCard>
        <HoverCard testID="itself" loadingText={LOADING}>
          Mesa 6, reservada
        </HoverCard>
        <HoverCard testID="off" loadingText={LOADING} disabled trigger={<Button>Mesa 7</Button>}>
          Não abre
        </HoverCard>
      </Stack>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const card = await open('mesa', canvasElement);
    await userEvent.click(within(card).getByRole('button', { name: 'Lançar pedido' }));
    await expect(within(card).getByText('Pedidos: 1')).toBeTruthy();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body().queryByTestId('mesa')).toBeNull());
    await waitFor(() => expect(within(canvasElement).getByTestId('mesa-trigger')).toHaveFocus());
    // On the text itself: the box that has the id lets a press beside its child through.
    await userEvent.click(within(canvasElement).getByText('Mesa 5, livre'));
    await body().findByTestId('text');
    await userEvent.click(body().getByTestId('text-layer-backdrop'));
    await waitFor(() => expect(body().queryByTestId('text')).toBeNull());
  },
};

/** A switch changes and opens by one press, a held avatar opens as the finger is lifted, a field keeps its typing. */
export const Controls: Story = {
  render: () => (
    <Box p={2}>
      <Stack gap={2}>
        <HoverCard testID="aberta" loadingText={LOADING} title="Mesa 4" trigger={<Switch label="Mesa aberta" />}>
          Dois pedidos em aberto
        </HoverCard>
        <HoverCard testID="paga" loadingText={LOADING} title="Mesa 4" trigger={<Checkbox label="Conta paga" />}>
          Dois pedidos em aberto
        </HoverCard>
        <HoverCard testID="garcom" loadingText={LOADING} title="Mesa 4" trigger={<Avatar alt="Ana" fallback="AL" />}>
          Dois pedidos em aberto
        </HoverCard>
        <HoverCard testID="campo" loadingText={LOADING} title="Mesa 4" trigger={<Input label="Garçom" onChange={() => undefined} />}>
          Dois pedidos em aberto
        </HoverCard>
        <HoverCard testID="cheio" loadingText={LOADING} title="Mesa 4" trigger={<Button fullWidth>Mesa inteira</Button>}>
          Dois pedidos em aberto
        </HoverCard>
      </Stack>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const control = within(canvasElement).getAllByRole('checkbox')[0]!;
    await userEvent.click(control);
    await body().findByTestId('aberta');
    await expect(control).toBeChecked();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body().queryByTestId('aberta')).toBeNull());
    await waitFor(() => expect(control).toHaveFocus());
    await userEvent.click(within(canvasElement).getByRole('textbox'));
    await userEvent.keyboard('Ana Lima');
    await expect(body().queryByTestId('campo-layer')).toBeNull();
  },
};

const PORTRAIT =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="teal"/></svg>';

const FORMS = [{ value: 'pix', label: 'Pix' }, { value: 'card', label: 'Cartão' }];

function BareRows(): React.JSX.Element {
  const [form, setForm] = React.useState('pix');
  return (
    <Stack gap={2}>
      <HoverCard testID="nome" loadingText={LOADING} title="Mesa 4" trigger={<Input label="Nome" />}>
        Dois pedidos
      </HoverCard>
      <HoverCard testID="forma" loadingText={LOADING} title="Mesa 4" trigger={<NativeSelect aria-label="Forma" options={FORMS} value={form} onChange={setForm} />}>
        Dois pedidos
      </HoverCard>
    </Stack>
  );
}

/** A field with no handler keeps its typing and its focus, and a select opens its own list: neither opens the card. */
export const BareFields: Story = {
  render: () => (
    <Box p={2}>
      <BareRows />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const field = within(canvasElement).getByRole('textbox');
    await userEvent.click(field);
    await userEvent.keyboard('Ana');
    await expect(field).toHaveFocus();
    await expect(field).toHaveValue('Ana');
    await expect(body().queryByTestId('nome-layer')).toBeNull();
    const select = within(canvasElement).getByRole('combobox');
    await userEvent.click(select);
    await userEvent.click(await body().findByText('Cartão'));
    await waitFor(() => expect(select).toHaveTextContent('Cartão'));
    await expect(body().queryByTestId('forma-layer')).toBeNull();
  },
};

const LOOKS: [string, Partial<HoverCardProps>][] = [
  ['Padrão', { showArrow: true }],
  ['Detalhado', { variant: 'detailed', avatar: PORTRAIT, showArrow: true }],
  ['Mínimo', { variant: 'minimal' }],
  ['Vidro', { variant: 'glass', showArrow: true }],
  ['Brilho', { glow: true }],
  ['Pulso', { pulse: true }],
  ['Carregando', { loading: true }],
];

/** Every variant and effect, one open at a time. */
export const Looks: Story = {
  render: () => (
    <Box p={2}>
      <Stack gap={2}>
        {LOOKS.map(([name, props]) => (
          <HoverCard
            key={name}
            testID={name}
            loadingText={LOADING}
            title="Mesa 4"
            description="Dois pedidos em aberto"
            trigger={<Button size="sm">{name}</Button>}
            {...props}
          >
            Salão, perto da janela
          </HoverCard>
        ))}
      </Stack>
    </Box>
  ),
  play: async ({ canvasElement }) => isInside(await open('Detalhado', canvasElement)),
};

const LINED_UP = ['bottom-start', 'bottom', 'bottom-end'] as const;

/** The card's edge is in line with the trigger's where it is asked for, and the arrow stays on the trigger. */
export const LinedUp: Story = {
  render: () => (
    <Box p={2} style={{ alignItems: 'center' }}>
      <Stack gap={2}>
        {LINED_UP.map((placement) => (
          <HoverCard
            key={placement}
            testID={placement}
            loadingText={LOADING}
            placement={placement}
            showArrow
            title="Mesa 4"
            trigger={<Button size="sm">{placement}</Button>}
          >
            Dois pedidos em aberto
          </HoverCard>
        ))}
      </Stack>
    </Box>
  ),
  play: async ({ canvasElement }) => isInside(await open('bottom-start', canvasElement)),
};

/** Long text wraps inside the card, which goes over a trigger at the foot of the window. */
export const LongText: Story = {
  render: () => (
    <Box p={1} style={{ minHeight: '100vh' as never, justifyContent: 'space-between' }}>
      <HoverCard testID="long" loadingText={LOADING} title={LONG} description={LONG} trigger={<Button size="sm">No alto</Button>}>
        {LONG}
      </HoverCard>
      <HoverCard testID="foot" loadingText={LOADING} title="Mesa 4" showArrow trigger={<Button size="sm">No pé</Button>}>
        {LONG}
      </HoverCard>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    isInside(await open('long', canvasElement));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body().queryByTestId('long')).toBeNull());
    const card = await open('foot', canvasElement);
    isInside(card);
    const trigger = within(canvasElement).getByTestId('foot-trigger').getBoundingClientRect();
    await expect(card.getBoundingClientRect().bottom).toBeLessThanOrEqual(trigger.top);
  },
};
