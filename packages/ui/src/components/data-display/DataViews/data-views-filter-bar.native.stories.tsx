import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { DataViewsCopyProvider } from './data-views-copy-context';
import { FilterDialog, GridFilterPanel } from './data-views-filter-panel.native';
import type { GridFilterPanelProps } from './data-views-filter-panel.native';
import { InlineFilterControls } from './data-views-inline-bar.native';
import { MoreFilters } from './data-views-more-filters.native';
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

type Comanda = { situacao: string; canal: string; mesa: string; garcom: string; setor: string; total: number; aberta?: string };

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

/** The fields a list filters by: the facets, the ranges and the quick chips. */
interface FieldSet {
  fields: FilterFieldConfig<Comanda>[];
  rangeFields: RangeFieldConfig<Comanda>[];
  quickFilters: QuickFilterConfig[];
}

const shortSet: FieldSet = { fields, rangeFields, quickFilters };

/** The longest labels a pt-BR list carries: every one over 40 characters, so it has to wrap at 320. */
const longSet: FieldSet = {
  fields: [
    facet('situacao', 'Situação da comanda no fechamento do caixa', [
      ['aberta', 'Aberta e aguardando o pagamento na mesa'],
      ['fechada', 'Fechada com pagamento confirmado pelo caixa'],
    ]),
    facet('setor', 'Setor de preparo responsável pelos pedidos', [
      ['cozinha', 'Cozinha quente do salão principal e varanda'],
      ['bar', 'Bar de drinks e bebidas da área externa'],
    ]),
  ],
  rangeFields: [{ id: 'total', label: 'Valor total consumido na comanda em reais', unit: 'R$', accessor: (row) => row.total }],
  quickFilters: [],
};

/** Every control inside the element ends inside it, and the page never scrolls sideways: a label too long for its line wraps instead. */
async function expectNothingClipped(element: HTMLElement): Promise<void> {
  const edge = element.getBoundingClientRect();
  const controls = [...element.querySelectorAll<HTMLElement>('[data-testid]')];
  await waitFor(() => expect(controls.filter((control) => control.getBoundingClientRect().right > edge.right + 1).map((control) => control.dataset.testid)).toEqual([]));
  const view = element.ownerDocument.defaultView;
  await expect(element.ownerDocument.documentElement.scrollWidth).toBeLessThanOrEqual((view?.innerWidth ?? 0) + 1);
}

/** A comandas list's filter state, held as `DataViewState` holds it. */
function useFilterState(initialRanges: Record<string, RangeValue>, set: FieldSet = shortSet) {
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
    fields: set.fields,
    rangeFields: set.rangeFields,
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
function FilterBar({ initialRanges = {}, set = shortSet }: { initialRanges?: Record<string, RangeValue>; set?: FieldSet }): React.JSX.Element {
  const { props, applied, toggle } = useFilterState(initialRanges, set);
  const all = React.useMemo(() => toOverflowFields(set.fields, set.rangeFields, set.quickFilters), [set]);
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

/**
 * Labels over 40 characters, with one of them applied: the bar keeps inline
 * only what fits whole, and "Mais" draws the rest with every label wrapping
 * inside its paper, never clipped, at 320 as at 1920.
 */
export const LongLabels: Story = {
  render: () => <FilterBar set={longSet} initialRanges={{ total: { min: 50 } }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expectNothingClipped(await canvas.findByTestId('comandas-inline-filters'));
    const more = canvas.queryByTestId('comandas-more-filters');
    if (more === null) return;
    await userEvent.click(more);
    const body = within(canvasElement.ownerDocument.body);
    const panel = await body.findByTestId('comandas-more-panel');
    await expectNothingClipped(panel);
    await expect(within(panel).getAllByText(/Situação da comanda no fechamento do caixa|Valor total consumido/).length).toBeGreaterThan(0);
  },
};

/** The narrow layout's modal: the same controls, and its own clear. */
function DialogHost({ set = shortSet }: { set?: FieldSet }): React.JSX.Element {
  const { props } = useFilterState({}, set);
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

/** The modal with labels and options over 40 characters: each wraps inside the dialog, nothing is clipped. */
export const LongLabelsDialog: Story = {
  render: () => <DialogHost set={longSet} />,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByTestId('comandas-filter-dialog');
    await expect(within(dialog).getByText('Aberta e aguardando o pagamento na mesa')).toBeInTheDocument();
    await expectNothingClipped(dialog);
  },
};

/** "Mais" holding a day range: its footer row is kept with nothing applied, so the panel never grows under the finger. */
function MoreDayRangeHost(): React.JSX.Element {
  const [pills, setPills] = React.useState<Record<string, string[]>>({});
  const [ranges, setRanges] = React.useState<Record<string, RangeValue>>({});
  const day: RangeFieldConfig<Comanda> = { id: 'aberta', kind: 'day', label: 'Aberta em', accessor: (row) => row.aberta };
  const anyApplied = Object.values(pills).some((values) => values.length > 0) || Object.values(ranges).some((range) => range.min !== undefined || range.max !== undefined);
  return (
    <MoreFilters
      fields={toOverflowFields(fields.slice(0, 2), [day], [])}
      pills={pills}
      ranges={ranges}
      onTogglePill={(fieldId, value, checked) =>
        setPills((before) => ({ ...before, [fieldId]: checked ? [...(before[fieldId] ?? []), value] : (before[fieldId] ?? []).filter((v) => v !== value) }))
      }
      onChangeRange={(fieldId, value) => setRanges((before) => ({ ...before, [fieldId]: value }))}
      onClearAll={() => {
        setPills({});
        setRanges({});
      }}
      anyApplied={anyApplied}
      testIdPrefix="comandas"
    />
  );
}

/** Opens "Mais" and returns its footer row. */
async function openMoreFooter(canvasElement: HTMLElement): Promise<HTMLElement> {
  await userEvent.click(await within(canvasElement).findByTestId('comandas-more-filters'));
  return within(canvasElement.ownerDocument.body).findByTestId('comandas-more-footer');
}

/** Nothing applied: the footer keeps its row but draws nothing, and the screen reader skips it, as on the web. */
export const MoreReservedFooter: Story = {
  render: () => <MoreDayRangeHost />,
  play: async ({ canvasElement }) => {
    const footer = await openMoreFooter(canvasElement);
    await expect(footer.getBoundingClientRect().height).toBeGreaterThan(0);
    await expect(getComputedStyle(footer).opacity).toBe('0');
    await expect(footer).toHaveAttribute('aria-hidden', 'true');
    await expect(within(canvasElement.ownerDocument.body).queryByTestId('comandas-more-clear-all')).toBeNull();
  },
};

/** A filter applied from inside "Mais": the same row now draws "Limpar filtros", and it clears. */
export const MoreAppliedFooter: Story = {
  render: () => <MoreDayRangeHost />,
  play: async ({ canvasElement }) => {
    const footer = await openMoreFooter(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await body.findByTestId('comandas-more-canal-loja'));
    await waitFor(() => expect(getComputedStyle(footer).opacity).toBe('1'));
    await expect(footer).not.toHaveAttribute('aria-hidden');
    await userEvent.click(await body.findByTestId('comandas-more-clear-all'));
    await waitFor(() => expect(getComputedStyle(footer).opacity).toBe('0'));
  },
};
