import type { Meta, StoryObj } from '@storybook/react-vite';
import React, { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { Input, type InputProps } from './index';
import { Box } from '../../../layout/Box/Box';
import { Stack } from '../../../layout/Stack/Stack';
import { Text } from '../../../typography/Text/Text';
import { Button } from '../../Button/Button';

const LONG_LABEL = 'Nome do cliente que vai ficar responsável pelo pagamento da comanda';

const meta: Meta<typeof Input> = {
  title: 'Form/InputOutlined',
  component: Input,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The `Input` of `@12-apps/ui/form/Input/outlined`: the outlined family alone (`outlined`, `glass`, `gradient`), on the web and on React Native.',
      },
    },
  },
  tags: ['autodocs', 'component:Input'],
  // The theme's own ground: the native Storybook leaves the page white in dark mode.
  decorators: [
    (Story) => (
      <Box bg="default" p={1}>
        <Story />
      </Box>
    ),
  ],
  argTypes: {
    variant: { control: 'select', options: ['outlined', 'glass', 'gradient'] },
    size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Controlled the way a shared screen writes it, with what it was told printed under it. */
function Controlled({ initial = '', ...props }: InputProps & { initial?: string }): React.ReactElement {
  const [value, setValue] = useState(initial);
  return (
    <Stack gap={1}>
      <Input fullWidth {...props} value={value} onChange={(event) => setValue(event.target.value)} />
      <Text dataTestId="reported">{`value: ${value}`}</Text>
    </Stack>
  );
}

export const Default: Story = {
  render: () => <Controlled label="Nome" placeholder="Como na comanda" dataTestId="name" />,
};

export const Variants: Story = {
  render: () => (
    <Stack gap={3}>
      <Input fullWidth label="Outlined" defaultValue="Ana Souza" />
      <Input fullWidth variant="glass" label="Glass" defaultValue="Ana Souza" />
      <Input fullWidth variant="gradient" label="Gradient" defaultValue="Ana Souza" />
    </Stack>
  ),
};

export const States: Story = {
  render: () => (
    <Stack gap={3}>
      <Input fullWidth label="Vazio" placeholder="Como na comanda" />
      <Input fullWidth label="Preenchido" defaultValue="Ana Souza" />
      <Input fullWidth label="Com erro" defaultValue="Ana" error helperText="Informe o sobrenome" />
      <Input fullWidth label="Em dúvida" defaultValue="Ana" tone="warning" helperText="Já existe uma Ana nesta mesa" />
      <Input fullWidth label="Desativado" defaultValue="Ana Souza" disabled />
      <Input fullWidth label="Carregando" defaultValue="Ana Souza" loading />
    </Stack>
  ),
};

/** No label: the field is named by `aria-label`, as a search field is. */
export const Search: Story = {
  render: () => (
    <Controlled
      type="search"
      size="sm"
      aria-label="Buscar no cardápio"
      placeholder="Buscar no cardápio"
      startAdornment="#"
      endAdornment={
        <Button variant="ghost" size="xs" aria-label="Limpar busca">
          x
        </Button>
      }
    />
  ),
};

export const LongLabel: Story = {
  render: () => <Input fullWidth label={LONG_LABEL} defaultValue="Maria Aparecida dos Santos" helperText="Aparece na comanda e no recibo" />,
};

/** `event.target.value` reaches the screen on both renderers, and an emptied field reports an empty string. */
export const Typing: Story = {
  render: () => <Controlled label="Nome" dataTestId="name" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByTestId('name'), 'Ana');
    await expect(canvas.getByTestId('reported')).toHaveTextContent('value: Ana');
    await userEvent.clear(canvas.getByTestId('name'));
    await expect(canvas.getByTestId('reported')).toHaveTextContent(/^value:\s*$/);
  },
};

/** Pressing the label focuses the field: `htmlFor` on the web, the label's own press on native. Filled, because the web's resting label lets the pointer through to the field. */
export const LabelFocus: Story = {
  render: () => <Controlled label="Nome" initial="Ana" dataTestId="name" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByText('Nome', { selector: 'label, div' }));
    await expect(canvas.getByTestId('name')).toHaveFocus();
  },
};
