import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import type { MultiSelectDropdownProps, MultiSelectOption } from './MultiSelectDropdown.base';
import { MultiSelectDropdown } from './MultiSelectDropdown.native';
import { Box } from '../Box/Box.native';

/** The native dropdown: a menu of checkboxes that stays open while they are toggled. */
const meta: Meta<typeof MultiSelectDropdown> = {
  title: 'Layout/ContentToolbar/Native',
  component: MultiSelectDropdown,
  tags: ['test', 'component:ContentToolbar'],
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof MultiSelectDropdown>;

const PAPEIS: MultiSelectOption[] = [
  { value: 'gerente', label: 'Gerente', count: 2 },
  { value: 'caixa', label: 'Caixa', count: 5 },
  { value: 'cozinha', label: 'Cozinha', count: 4 },
];

const LONGOS: MultiSelectOption[] = [
  { value: 'a', label: 'Atendimento no salão e entrega para retirada no balcão', count: 128 },
  { value: 'b', label: 'Conferênciadoestoquedeprodutosperecíveiseembalagens' },
];

const SESSENTA: MultiSelectOption[] = Array.from({ length: 60 }, (_, index) => ({
  value: `mesa-${index + 1}`,
  label: `Mesa ${index + 1}`,
}));

type HeldProps = Partial<MultiSelectDropdownProps> & { initial?: string[] };

/** The control with a selection of its own, as a screen holds it. */
function Held({ initial = [], options = PAPEIS, ...props }: HeldProps): React.JSX.Element {
  const [selected, setSelected] = React.useState<ReadonlySet<string>>(() => new Set(initial));
  return (
    <MultiSelectDropdown
      label="Papéis"
      allLabel="Todos"
      clearText="Limpar"
      clearLabel="Limpar papéis"
      extraOptionsHeading="Opções"
      searchPlaceholder="Buscar…"
      noResultsLabel="Nenhum resultado"
      data-testid="papeis"
      {...props}
      options={options}
      selected={selected}
      onToggle={(value, checked) =>
        setSelected((now) => {
          const next = new Set(now);
          if (checked) next.add(value);
          else next.delete(value);
          return next;
        })
      }
      onClear={() => setSelected(new Set())}
    />
  );
}

/** The three triggers, as a toolbar, a filter column and a filter row draw them. */
export const Layouts: Story = {
  render: () => (
    <Box p={4} gap={4} align="start">
      <Held />
      <Held layout="stacked" initial={['caixa']} />
      <Held layout="pill" initial={['caixa', 'cozinha']} />
      <Held layout="pill" />
    </Box>
  ),
};

/** Toggle two options with the menu open, then clear them from the footer. */
export const Selecting: Story = {
  render: () => (
    <Box p={4} align="end">
      <Held />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByTestId('papeis'));
    await userEvent.click(await canvas.findByRole('checkbox', { name: 'Caixa (5)' }));
    await userEvent.click(canvas.getByRole('checkbox', { name: 'Cozinha (4)' }));
    await waitFor(() => expect(canvas.getByTestId('papeis')).toHaveTextContent('Caixa (+1)'));
    await userEvent.click(canvas.getByTestId('papeis-clear'));
    await waitFor(() => expect(canvas.queryByRole('checkbox')).toBeNull());
    await expect(canvas.getByTestId('papeis')).toHaveTextContent('Todos');
  },
};

/** Long pt-BR names, on the trigger and in the menu, with the extra section under them. */
export const LongLabels: Story = {
  render: () => (
    <Box p={4} gap={4} align="start">
      <Held
        layout="pill"
        label="Setores responsáveis pelo atendimento"
        options={LONGOS}
        initial={['a']}
        searchable
        extraOptions={[{ id: 'inativos', label: 'Mostrar setores inativos', checked: false, onCheckedChange: () => {} }]}
      />
      <Held layout="stacked" options={LONGOS} initial={['b']} />
      <Held options={LONGOS} initial={['a']} />
    </Box>
  ),
};

/** Sixty options: the list scrolls between the search field and the footer. */
export const ManyOptions: Story = {
  render: () => (
    <Box p={4} align="end">
      <Held label="Mesas" options={SESSENTA} initial={['mesa-2']} />
    </Box>
  ),
};
