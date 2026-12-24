import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { DataViewsCopyProvider } from './data-views-copy-context';
import { FilterDialog, GridFilterPanel } from './data-views-filter-panel.native';
import type { GridFilterPanelProps } from './data-views-filter-panel.native';
import { InlineFilterControls } from './data-views-inline-bar.native';
import { toOverflowFields, useFilterOverflow } from './data-views-overflow.native';
import type { FilterFieldConfig, QuickFilterConfig, RangeFieldConfig, RangeValue } from './data-views-types';
import { Button } from '../../form/Button/index.native';
import { Box } from '../../layout/Box/Box.native';
import { TableFilter } from '../../layout/TableFilter/index.native';
import { Text } from '../../typography/Text/Text.native';
import { PT_BR_DATA_VIEWS_COPY } from '../../../pt-BR.data-display';
import { PT_BR_TABLE_FILTER_COPY } from '../../../pt-BR.layout';

/** The native filter bar: the inline controls the measured split keeps, "Mais", "Limpar", and the panel and dialog. */
const meta: Meta<typeof InlineFilterControls> = {
  title: 'Data Display/DataViews/FilterBar/Native',
  component: InlineFilterControls,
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

type Comanda = { situacao: string; canal: string; mesa: string; garcom: string; setor: string; total: number };

const facet = (id: keyof Comanda & string, label: string, options: [string, string][]): FilterFieldConfig<Comanda> => ({
  id,
  label,
  options: options.map(([value, text]) => ({ value, label: text })),
});

/** Five pills, as the run gate asks. */
const fields: FilterFieldConfig<Comanda>[] = [
  facet('situacao', 'Situação', [['aberta', 'Aberta'], ['fechada', 'Fechada']]),
  facet('canal', 'Canal', [['loja', 'Loja'], ['ifood', 'iFood']]),
  facet('mesa', 'Mesa', [['balcao', 'Balcão'], ['salao', 'Salão']]),
  facet('garcom', 'Garçom', [['ana', 'Ana'], ['joao', 'João']]),
  facet('setor', 'Setor', [['cozinha', 'Cozinha'], ['bar', 'Bar']]),
];
const rangeFields: RangeFieldConfig<Comanda>[] = [
  { id: 'total', label: 'Valor', unit: 'R$', accessor: (row) => row.total },
];
const quickFilters: QuickFilterConfig[] = [{ id: 'balcao', label: 'No balcão', fieldId: 'mesa', value: 'balcao' }];

/** A comandas list's filter state, held as `DataViewState` holds it. */
function useFilterState(initialRanges: Record<string, RangeValue>) {
  const [search, setSearch] = React.useState('');
  const [pills, setPills] = React.useState<Record<string, string[]>>({});
  const [ranges, setRanges] = React.useState<Record<string, RangeValue>>(initialRanges);
  const [clearKey, setClearKey] = React.useState(0);
  const toggle = (fieldId: string, value: string, checked: boolean): void =>
    setPills((before) => {
      const now = new Set(before[fieldId] ?? []);
      if (checked) now.add(value);
      else now.delete(value);
      return { ...before, [fieldId]: [...now] };
    });
  const applied =
    Object.values(pills).filter((values) => values.length > 0).length +
    Object.values(ranges).filter((range) => range.min !== undefined || range.max !== undefined).length;
  const props: GridFilterPanelProps<Comanda> = {
    testIdPrefix: 'comandas',
    search,
    fields,
    rangeFields,
    pills,
    ranges,
    clearKey,
    onSearchChange: setSearch,
    onTogglePill: toggle,
    onChangeRange: (fieldId, value) => setRanges((before) => ({ ...before, [fieldId]: value })),
    onClearField: (fieldId) => {
      setPills((before) => ({ ...before, [fieldId]: [] }));
      setRanges((before) => ({ ...before, [fieldId]: {} }));
    },
    onClearAll: () => {
      setSearch('');
      setPills({});
      setRanges({});
      setClearKey((key) => key + 1);
    },
  };
  return { props, applied, toggle };
}

/** The toolbar row: it carries the measurement, and the controls draw the rung it picked. */
function FilterBar({ initialRanges = {} }: { initialRanges?: Record<string, RangeValue> }): React.JSX.Element {
  const { props, applied, toggle } = useFilterState(initialRanges);
  const all = React.useMemo(() => toOverflowFields(fields, rangeFields, quickFilters), []);
  const split = useFilterOverflow(all, props.pills, props.ranges, false, false, false);
  return (
    <Box direction="row" align="center" {...split.measureProps}>
      <InlineFilterControls
        {...props}
        split={split}
        activeFilterCount={applied}
        onToggleQuick={(quick) => toggle(quick.fieldId, quick.value, !(props.pills[quick.fieldId] ?? []).includes(quick.value))}
      />
    </Box>
  );
}

/** Five pills and a set range: what fits stays inline, the rest goes behind "Mais", and "Limpar" shows. */
export const Bar: Story = {
  render: () => <FilterBar initialRanges={{ total: { min: 50, max: 200 } }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId('comandas-inline-filters')).toBeInTheDocument();
    await expect(await canvas.findByTestId('comandas-clear-all')).toBeInTheDocument();
  },
};

/** The same bar after "Limpar": the range is cleared and "Limpar" goes away. */
export const Cleared: Story = {
  render: () => <FilterBar initialRanges={{ total: { min: 50, max: 200 } }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByTestId('comandas-clear-all'));
    await waitFor(() => expect(canvas.queryByTestId('comandas-clear-all')).toBeNull());
  },
};

/** Nothing applied: no "Limpar" on the bar. */
export const Idle: Story = {
  render: () => <FilterBar />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId('comandas-inline-filters')).toBeInTheDocument();
    await waitFor(() => expect(canvas.queryByTestId('comandas-clear-all')).toBeNull());
  },
};

/** The slide-in panel beside the grid: keyword, a checkbox list per facet, and the range. */
function PanelHost(): React.JSX.Element {
  const { props } = useFilterState({ total: { min: 50 } });
  const { height } = useWindowDimensions();
  return (
    <View style={{ height }}>
      <TableFilter open onOpenChange={() => undefined} copy={PT_BR_TABLE_FILTER_COPY}>
        <TableFilter.Layout>
          <TableFilter.Main>
            <Box p={2}>
              <Text>Comandas abertas</Text>
            </Box>
          </TableFilter.Main>
          <GridFilterPanel {...props} />
        </TableFilter.Layout>
      </TableFilter>
    </View>
  );
}

export const Panel: Story = {
  render: () => <PanelHost />,
  parameters: { layout: 'fullscreen' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const loja = await canvas.findByTestId('comandas-filter-canal-loja');
    await userEvent.click(loja);
    await expect(loja).toHaveAttribute('aria-checked', 'true');
  },
};

/** The narrow layout's modal: the same controls, and its own clear. */
function DialogHost(): React.JSX.Element {
  const { props } = useFilterState({});
  const [open, setOpen] = React.useState(true);
  return (
    <TableFilter open={false} onOpenChange={() => undefined} copy={PT_BR_TABLE_FILTER_COPY}>
      <Button variant="outline" onClick={() => setOpen(true)} dataTestId="comandas-open-filters">
        Filtros
      </Button>
      <FilterDialog {...props} open={open} onClose={() => setOpen(false)} />
    </TableFilter>
  );
}

export const Dialog: Story = {
  render: () => <DialogHost />,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByTestId('comandas-filter-dialog');
    await expect(within(dialog).getByTestId('comandas-filter-canal-loja')).toBeInTheDocument();
  },
};

/** The modal's own close: the header's button takes it away. */
export const DialogClosed: Story = {
  render: () => <DialogHost />,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await body.findByTestId('comandas-filter-dialog-close-button'));
    await waitFor(() => expect(body.queryByTestId('comandas-filter-dialog')).toBeNull());
  },
};
