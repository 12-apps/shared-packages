import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import type { SelectOption, SelectValue } from './Select.base';
import { MenuSelect } from './Select.menu';

import { Box } from '../../layout/Box/Box';

const DAYS: SelectOption[] = [
  { value: 'seg', label: 'Segunda-feira' },
  { value: 'ter', label: 'Terça-feira' },
  { value: 'qua', label: 'Quarta-feira (fechado)', disabled: true },
  { value: 'qui', label: 'Quinta-feira' },
];

const LONG: SelectOption[] = [
  { value: 'retirada', label: 'Retirada no balcão da loja da Avenida Presidente Juscelino Kubitschek' },
  { value: 'entrega', label: 'Entrega em domicílio, com taxa calculada pela distância até o endereço' },
];

interface DemoProps {
  options: SelectOption[];
  initial?: SelectValue;
  label?: string;
  'aria-label'?: string;
  helperText?: string;
  placeholder?: string;
  placement?: 'top' | 'bottom';
  disabled?: boolean;
  error?: boolean;
}

/** The value held by the caller, as both renderers read it. */
function MenuSelectDemo({ initial = '', ...props }: DemoProps): React.JSX.Element {
  const [value, setValue] = React.useState<SelectValue>(initial);
  return (
    <MenuSelect
      {...props}
      dataTestId="menu-select"
      value={value}
      onChange={(event) => setValue(event.target.value as SelectValue)}
    />
  );
}

const meta: Meta<typeof MenuSelectDemo> = {
  title: 'Form/MenuSelect',
  component: MenuSelectDemo,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:MenuSelect'],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { options: DAYS, label: 'Dia', placeholder: 'Escolha um dia', helperText: 'Dia da entrega' },
};

/** No visible label: the `aria-label` is the control's whole name. */
export const NamedByAriaLabel: Story = {
  args: { options: DAYS, initial: 'ter', 'aria-label': 'Dia da entrega' },
};

export const Disabled: Story = {
  args: { options: DAYS, label: 'Dia', initial: 'seg', disabled: true },
};

export const ErrorState: Story = {
  args: { options: DAYS, label: 'Dia', placeholder: 'Escolha um dia', error: true, helperText: 'Escolha um dia' },
};

export const OneOption: Story = {
  args: { options: DAYS.slice(0, 1), label: 'Dia', initial: 'seg' },
};

export const NoOptions: Story = {
  args: { options: [], label: 'Dia', placeholder: 'Nenhum dia disponível' },
};

export const LongOption: Story = {
  args: { options: LONG, label: 'Como você quer receber', initial: 'retirada' },
};

function ManyDemo(): React.JSX.Element {
  const [chosen, setChosen] = React.useState<SelectValue[]>(['seg']);
  return (
    <MenuSelect
      multiple
      displayEmpty
      tickChosen
      touchRows
      maxHeight={294}
      dataTestId="menu-select"
      label="Dias"
      options={DAYS}
      value={chosen}
      renderValue={() => (chosen.length === 0 ? 'Escolha os dias' : `${chosen.length} de ${DAYS.length} dias`)}
      onChange={(event) => setChosen(event.target.value as SelectValue[])}
    />
  );
}

/** `multiple`: the list stays open, with a tick on each chosen row and rows a finger can press. */
export const Many: Story = { args: { options: DAYS }, render: () => <ManyDemo /> };

/** `placement="top"`: the list opens over a field near the bottom edge. */
export const OpensAbove: Story = {
  args: { options: DAYS },
  render: () => (
    <Box minHeight={320} justify="end">
      <MenuSelectDemo label="Dia" options={DAYS} initial="seg" placement="top" />
    </Box>
  ),
};
