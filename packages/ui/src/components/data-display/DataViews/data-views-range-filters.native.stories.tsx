import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { drawnGround } from './__stories__/drawn-ground';
import { PillControl } from './data-views-category-pill.native';
import { DataViewsCopyProvider } from './data-views-copy-context';
import { PanelRangeField, RangePill } from './data-views-range-pill.native';
import type { FilterFieldConfig, RangeFieldConfig, RangeValue } from './data-views-types';
import { Box } from '../../layout/Box/Box.native';
import { TableFilterContext } from '../../layout/TableFilter/index.native';
import { Text } from '../../typography/Text/Text.native';
import { PT_BR_DATA_VIEWS_COPY } from '../../../pt-BR.data-display';
import { getContrastRatio } from '../../../tokens/color';
import { PT_BR_TABLE_FILTER_COPY } from '../../../pt-BR.layout';

/** The native filter bar's pills: a category tree, a flat multi-select, a value range and a day range. */
const meta: Meta<typeof RangePill> = {
  title: 'Data Display/DataViews/RangeFilters/Native',
  component: RangePill,
  parameters: { layout: 'padded' },
  tags: ['test', 'component:DataViews'],
  decorators: [
    (Story) => (
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <Box bg="default" p={1}>
          <Story />
        </Box>
      </DataViewsCopyProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj;

type Comanda = { categoria: string; situacao: string; total: number; aberta: string };

const categoria: FilterFieldConfig<Comanda> = {
  id: 'categoria',
  label: 'Categoria',
  control: 'category',
  options: [
    { value: 'bebidas', label: 'Bebidas' },
    { value: 'aguas', label: 'Águas', parentId: 'bebidas' },
    { value: 'sucos', label: 'Sucos', parentId: 'bebidas' },
    { value: 'pratos', label: 'Pratos' },
    { value: 'massas', label: 'Massas', parentId: 'pratos' },
  ],
};
const situacao: FilterFieldConfig<Comanda> = {
  id: 'situacao',
  label: 'Situação',
  options: [
    { value: 'aberta', label: 'Aberta' },
    { value: 'fechada', label: 'Fechada' },
  ],
};
const total: RangeFieldConfig<Comanda> = {
  id: 'total',
  label: 'Valor',
  unit: 'R$',
  accessor: (row) => row.total,
  presets: [
    { id: 'ate-50', label: 'Até R$ 50', range: { max: 50 } },
    { id: 'acima-200', label: 'Acima de R$ 200', range: { min: 200 } },
  ],
};
const aberta: RangeFieldConfig<Comanda> = { id: 'aberta', kind: 'day', label: 'Data', accessor: (row) => row.aberta };

/** The slide-in panel's two range fields, each holding its own value, inside an open panel. */
function PanelFields(): React.JSX.Element {
  const [value, setValue] = React.useState<RangeValue>({});
  const [day, setDay] = React.useState<RangeValue>({});
  const filter = React.useMemo(
    () => ({ open: true, onOpenChange: () => undefined, hasActiveFilters: false, copy: PT_BR_TABLE_FILTER_COPY }),
    [],
  );
  return (
    <TableFilterContext.Provider value={filter}>
      <Box gap={2} maxWidth={360}>
        <Text size={12} color="secondary">
          Filtros das comandas
        </Text>
        <PanelRangeField field={total} value={value} onChange={setValue} testId="painel-total" />
        <PanelRangeField field={aberta} value={day} onChange={setDay} testId="painel-aberta" />
      </Box>
    </TableFilterContext.Provider>
  );
}

/** A comandas list's filter row, holding its state as `DataViewState` does. */
function FilterRow({
  initial = {},
  pills = [categoria, situacao],
  ranges: rangeFields = [total, aberta],
}: {
  initial?: Record<string, RangeValue>;
  pills?: FilterFieldConfig<Comanda>[];
  ranges?: RangeFieldConfig<Comanda>[];
}): React.JSX.Element {
  const [picked, setPicked] = React.useState<Record<string, string[]>>({});
  const [ranges, setRanges] = React.useState<Record<string, RangeValue>>(initial);
  const toggle = (fieldId: string, value: string, checked: boolean): void =>
    setPicked((before) => {
      const now = new Set(before[fieldId] ?? []);
      if (checked) now.add(value);
      else now.delete(value);
      return { ...before, [fieldId]: [...now] };
    });
  const range = (field: RangeFieldConfig<Comanda>): React.JSX.Element => (
    <RangePill
      field={field}
      value={ranges[field.id] ?? {}}
      onChange={(value) => setRanges((before) => ({ ...before, [field.id]: value }))}
      testIdPrefix="comandas"
    />
  );
  return (
    <Box direction="row" wrap gap={1}>
      {pills.map((field) => (
        <PillControl
          key={field.id}
          fieldId={field.id}
          pill={field}
          selected={picked[field.id] ?? []}
          onTogglePill={toggle}
          onClearField={(fieldId) => setPicked((before) => ({ ...before, [fieldId]: [] }))}
          testIdPrefix="comandas"
        />
      ))}
      {rangeFields.map((field) => (
        <React.Fragment key={field.id}>{range(field)}</React.Fragment>
      ))}
    </Box>
  );
}

/** Each pill at rest: a tap on a range opens its popover; a preset applies, and its ✕ clears. */
export const Pills: Story = {
  render: () => <FilterRow />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByTestId('comandas-range-total'));
    await userEvent.click(await body.findByTestId('comandas-range-total-preset-acima-200'));
    await expect(canvas.getByTestId('comandas-range-total-label')).toHaveTextContent('Valor: ≥ R$ 200');
    await userEvent.click(body.getByTestId('comandas-range-total-clear'));
    await expect(canvas.getByTestId('comandas-range-total-label')).toHaveTextContent('Valor');
  },
};

/** An inverted window: applied, matching nothing, and saying so in the danger ink. */
export const Inverted: Story = {
  render: () => <FilterRow initial={{ total: { min: 200, max: 50 } }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByTestId('comandas-range-total'));
    await expect(await body.findByTestId('comandas-range-total-inverted')).toHaveTextContent(
      PT_BR_DATA_VIEWS_COPY.filters.rangeInvalid,
    );
  },
};

/** A day range open: its presets, the `De`/`Até` pair and the calendar under them. */
export const DayRange: Story = {
  render: () => <FilterRow initial={{ aberta: { min: '2026-12-01', max: '2026-12-10' } }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByTestId('comandas-range-aberta'));
    await expect(await body.findByTestId('comandas-range-aberta-calendar')).toBeInTheDocument();
    await expect(body.getByTestId('comandas-range-aberta-calendar-hint')).toHaveTextContent('Data: 01/12–10/12');
  },
};

/** Long pt-BR labels, as a host's own fields can name them: each pill stays inside the row at 320. */
export const LongLabels: Story = {
  render: () => (
    <FilterRow
      pills={[{ ...categoria, label: 'Categoria do cardápio de bebidas e sobremesas da casa' }]}
      ranges={[{ ...total, label: 'Valor total da comanda com a taxa de serviço' }]}
      initial={{ total: { min: 200 } }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const row = canvasElement.getBoundingClientRect();
    for (const id of ['comandas-filter-categoria-trigger', 'comandas-range-total']) {
      const pill = canvas.getByTestId(id).getBoundingClientRect();
      await expect(pill.right).toBeLessThanOrEqual(row.right + 0.5);
    }
    await expect(canvas.getByTestId('comandas-range-total-label')).toHaveTextContent(
      'Valor total da comanda com a taxa de serviço: ≥ R$ 200',
    );
  },
};

/** The same ranges on the slide-in panel: the numeric control with its presets below, and the day pair. */
export const Panel: Story = {
  render: () => <PanelFields />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('painel-total-preset-ate-50'));
    await expect(canvas.getByTestId('painel-total-preset-ate-50')).toHaveAttribute('aria-pressed', 'true');
    // The active part's label holds 4.5:1 on its own pill (FUT-9056).
    const label = within(canvas.getByTestId('painel-total-preset-ate-50')).getByText('Até R$ 50');
    await expect(getContrastRatio(getComputedStyle(label).color, drawnGround(label))).toBeGreaterThanOrEqual(4.5);
    await expect(canvas.getByTestId('painel-aberta-calendar')).toBeInTheDocument();
  },
};
