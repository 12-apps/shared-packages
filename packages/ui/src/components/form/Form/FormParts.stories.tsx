import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import { Form, FormControl, FormField, FormLabel, FormMessage } from './index';
import { Box } from '../../layout/Box/Box';
import { BoxButton } from '../../layout/BoxButton/BoxButton';
import { Stack } from '../../layout/Stack/Stack';
import { Text } from '../../typography/Text/Text';
import { Button } from '../Button/Button';
import { Input } from '../Input/outlined';
import { NumberField } from '../NumberField/NumberField';
import { Textarea } from '../Textarea/Textarea';

const LONG_LABEL = 'Nome do cliente que vai ficar responsável pelo pagamento da comanda';

const meta: Meta<typeof Form> = {
  title: 'Form/FormParts',
  component: Form,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The five parts of `@12-apps/ui/form/Form` on the web and on React Native, from neutral props alone. An `Input` whose `id` is the field `name` takes the focus when the label is pressed.',
      },
    },
  },
  tags: ['autodocs', 'component:Form'],
  // The theme's own ground: the native Storybook leaves the page white in dark mode.
  decorators: [
    (Story) => (
      <Box bg="default" p={1}>
        <Story />
      </Box>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Form maxWidth="sm">
      <FormField name="customer" label="Nome" required>
        <Input id="customer" fullWidth placeholder="Como na comanda" />
      </FormField>
      <FormField name="phone" label="Telefone" helperText="Só para avisar que o pedido saiu">
        <Input id="phone" type="tel" fullWidth placeholder="(48) 99999-0000" />
      </FormField>
      <Button>Salvar cliente</Button>
    </Form>
  ),
};

export const States: Story = {
  render: () => (
    <Form>
      <FormField name="plain" label="Nome">
        <Input id="plain" fullWidth defaultValue="Ana Souza" />
      </FormField>
      <FormField name="helped" label="Telefone" helperText="Com DDD">
        <Input id="helped" fullWidth defaultValue="(48) 99999-0000" />
      </FormField>
      <FormField name="wrong" label="E-mail" required error="Informe um e-mail válido">
        <Input id="wrong" fullWidth defaultValue="ana@" error />
      </FormField>
      <FormField name="off" label="Mesa" helperText="Definida pela comanda">
        <Input id="off" fullWidth defaultValue="12" disabled />
      </FormField>
    </Form>
  ),
};

export const LongLabel: Story = {
  render: () => (
    <Form>
      <FormField name="payer" label={LONG_LABEL} required error="Informe o nome de quem vai pagar, como aparece no documento apresentado">
        <Input id="payer" fullWidth error />
      </FormField>
    </Form>
  ),
};

export const Spacing: Story = {
  render: () => (
    <Stack gap={5}>
      {(['xs', 'sm', 'md', 'lg', 'xl'] as const).map((spacing) => (
        <Form key={spacing} spacing={spacing}>
          <FormField name={`${spacing}-street`} label={`Rua (${spacing})`}>
            <Input id={`${spacing}-street`} fullWidth />
          </FormField>
          <FormField name={`${spacing}-number`} label="Número">
            <Input id={`${spacing}-number`} fullWidth />
          </FormField>
        </Form>
      ))}
    </Stack>
  ),
};

export const MaxWidth: Story = {
  render: () => (
    <Stack gap={3}>
      {(['sm', 'md', 'lg', 'xl', 'full'] as const).map((maxWidth) => (
        <Form key={maxWidth} maxWidth={maxWidth}>
          <FormField name={`width-${maxWidth}`} label={maxWidth}>
            <Input id={`width-${maxWidth}`} fullWidth />
          </FormField>
        </Form>
      ))}
    </Stack>
  ),
};

/** `horizontal` and `stepped` draw the column `vertical` does, on both renderers. */
export const Variants: Story = {
  render: () => (
    <Stack gap={5}>
      {(['vertical', 'horizontal', 'stepped', 'inline'] as const).map((variant) => (
        <Form key={variant} variant={variant}>
          <FormField name={`${variant}-first`} label={`Nome (${variant})`}>
            <Input id={`${variant}-first`} />
          </FormField>
          <FormField name={`${variant}-last`} label="Sobrenome">
            <Input id={`${variant}-last`} />
          </FormField>
        </Form>
      ))}
    </Stack>
  ),
};

/** Two fields share a row and shrink to fit it, down to a 320 screen. */
export const SideBySide: Story = {
  render: () => (
    <Form>
      <Stack direction="row" gap={2} dataTestId="pair">
        <FormField name="pair-first" label="Nome" required dataTestId="first">
          <Input id="pair-first" fullWidth />
        </FormField>
        <FormField name="pair-last" label="Tempo de preparo" helperText="Do pedido até a mesa" dataTestId="last">
          <NumberField id="pair-last" value={15} suffix="min" onChange={() => undefined} />
        </FormField>
      </Stack>
    </Form>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const boxOf = (id: string): DOMRect => canvas.getByTestId(id).getBoundingClientRect();
    await expect(boxOf('first').right).toBeLessThanOrEqual(boxOf('last').left);
    await expect(boxOf('last').right).toBeLessThanOrEqual(boxOf('pair').right + 1);
  },
};

/** Pressing a label focuses the field its `htmlFor` names, and one that names nothing does nothing. */
export const LabelFocus: Story = {
  render: () => (
    <Form>
      <FormField name="focus-name" label="Nome" dataTestId="name">
        <Input id="focus-name" fullWidth dataTestId="name-input" />
      </FormField>
      <FormField name="focus-city" label="Cidade" dataTestId="city">
        <Input id="focus-city" fullWidth dataTestId="city-input" />
      </FormField>
      <FormControl>
        <FormLabel htmlFor="focus-nobody" dataTestId="nobody">
          Sem campo
        </FormLabel>
        <Text>Nenhum campo tem esse id.</Text>
      </FormControl>
    </Form>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('city-label'));
    await expect(canvas.getByTestId('city-input')).toHaveFocus();
    await userEvent.click(canvas.getByTestId('name-label'));
    await expect(canvas.getByTestId('name-input')).toHaveFocus();
    await userEvent.click(canvas.getByTestId('nobody'));
    await expect(canvas.getByTestId('city-input')).not.toHaveFocus();
  },
};

/** A message with an `id` describes the field whose `aria-describedby` names it. */
export const DescribedField: Story = {
  render: () => (
    <FormControl>
      <FormLabel htmlFor="described-cep" required>
        CEP
      </FormLabel>
      <Input id="described-cep" fullWidth defaultValue="8801" error aria-describedby="described-cep-status" dataTestId="cep" />
      <FormMessage id="described-cep-status" error dataTestId="status">
        CEP inválido: são oito números
      </FormMessage>
    </FormControl>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('cep')).toHaveAttribute('aria-describedby', canvas.getByTestId('status').id);
  },
};

/** A `Textarea` takes its name, its message and the label's press as an `Input` does; a disabled one is not focused. */
export const LabelledTextarea: Story = {
  render: () => (
    <Form>
      <FormControl>
        <FormLabel htmlFor="note" dataTestId="note-label">
          Observações do pedido
        </FormLabel>
        <Textarea id="note" aria-describedby="note-status" placeholder="Sem cebola, ponto da carne" dataTestId="note" />
        <FormMessage id="note-status" dataTestId="note-status">
          Sai impresso na comanda da cozinha
        </FormMessage>
      </FormControl>
      <FormControl>
        <FormLabel htmlFor="closed-note" dataTestId="closed-label">
          Observações da comanda fechada
        </FormLabel>
        <Textarea id="closed-note" disabled defaultValue="Mesa da janela" dataTestId="closed" />
      </FormControl>
    </Form>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // On native the label names the field in a render after the first one, so its name is waited for.
    const note = await canvas.findByRole('textbox', { name: 'Observações do pedido' });
    await expect(note).toHaveAttribute('aria-describedby', canvas.getByTestId('note-status').id);
    await userEvent.click(canvas.getByTestId('note-label'));
    await expect(note).toHaveFocus();
    await userEvent.click(canvas.getByTestId('closed-label'));
    await expect(await canvas.findByRole('textbox', { name: 'Observações da comanda fechada' })).not.toHaveFocus();
  },
};

/** In an inline form a box shares its line by its `display`, until a flex prop or a grid gives it one of its own. */
export const InlineBoxes: Story = {
  render: () => (
    <Form variant="inline">
      <BoxButton bordered bg="paper" p={1} dataTestId="first">
        <Text>Mesa 12</Text>
      </BoxButton>
      <BoxButton bordered bg="paper" p={1} dataTestId="beside">
        <Text>Balcão</Text>
      </BoxButton>
      <BoxButton bordered bg="paper" p={1} direction="row" gap={1} dataTestId="laid-out">
        <Text>Comanda 48</Text>
        <Text>Aberta</Text>
      </BoxButton>
      <Box bordered p={1} display="inline-flex" columns={2} dataTestId="grid">
        <Text>Subtotal</Text>
        <Text>R$ 84,00</Text>
      </Box>
      <Box bordered p={1} display="inline-block" dataTestId="last">
        <Text>Fim</Text>
      </Box>
    </Form>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const boxOf = (id: string): DOMRect => canvas.getByTestId(id).getBoundingClientRect();
    await expect(boxOf('beside').left).toBeGreaterThanOrEqual(boxOf('first').right);
    await expect(boxOf('laid-out').top).toBeGreaterThanOrEqual(boxOf('beside').bottom);
    await expect(boxOf('grid').top).toBeGreaterThanOrEqual(boxOf('laid-out').bottom);
    await expect(boxOf('last').top).toBeGreaterThanOrEqual(boxOf('grid').bottom);
  },
};
