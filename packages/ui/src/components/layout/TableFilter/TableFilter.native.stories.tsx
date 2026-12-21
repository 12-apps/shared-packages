import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import * as React from 'react';
import { Text, useWindowDimensions, View } from 'react-native';

import { TableFilter, type TableFilterRange } from './index.native';
import { PT_BR_TABLE_FILTER_COPY } from '../../../pt-BR';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Button } from '../../form/Button/Button.native';

interface ShopProps {
  /** The panel as the story starts. */
  open?: boolean;
  keyword?: string;
  range?: TableFilterRange;
  /** Words long enough to wrap in the panel. */
  long?: boolean;
}

const CATEGORIES = [
  { value: 'drinks', label: 'Bebidas', count: 12 },
  { value: 'snacks', label: 'Petiscos', count: 7 },
  { value: 'cleaning', label: 'Limpeza', count: 3 },
];
const LONG = [
  { value: 'drinks', label: 'Bebidas sem álcool, sucos naturais e água mineral com gás', count: 1200 },
  { value: 'snacks', label: 'Petiscos' },
];
const PRODUCTS = Array.from({ length: 24 }, (_, index) => `Produto ${index + 1}`);

/** A product list with its filters: narrow the window under 600px and the panel covers the list. */
function Shop({ open: startOpen = true, keyword: startKeyword = '', range = {}, long = false }: ShopProps): React.JSX.Element {
  const { height } = useWindowDimensions();
  const { palette } = useUiTheme();
  const [open, setOpen] = React.useState(startOpen);
  const [keyword, setKeyword] = React.useState(startKeyword);
  const [selected, setSelected] = React.useState<ReadonlySet<string>>(new Set(['drinks']));
  const [price, setPrice] = React.useState(range);
  const toggle = (value: string, checked: boolean): void =>
    setSelected((before) => new Set(checked ? [...before, value] : [...before].filter((one) => one !== value)));
  return (
    <View style={{ height, backgroundColor: palette.background.default }}>
      <View style={{ alignItems: 'flex-end', padding: 8 }}>
        <Button testID="trigger" aria-expanded={open} onClick={() => setOpen(!open)}>Filtros</Button>
      </View>
      <TableFilter copy={PT_BR_TABLE_FILTER_COPY} open={open} onOpenChange={setOpen}>
        <TableFilter.Layout>
          <TableFilter.Main>
            {PRODUCTS.map((name) => <Text key={name} style={{ padding: 12, color: palette.text.primary }}>{name}</Text>)}
          </TableFilter.Main>
          <TableFilter.Panel
            ariaLabel="Filtros"
            clearTestId="clear-all"
            onClearAll={() => { setKeyword(''); setSelected(new Set()); setPrice({}); }}
          >
            <TableFilter.Keyword value={keyword} onChange={setKeyword} label="Palavra-chave" placeholder="Buscar" testId="keyword" />
            <TableFilter.Section title={long ? 'Características do produto que aparecem na vitrine da loja' : 'Atributos'}>
              <TableFilter.CheckboxField
                label="Categoria"
                options={long ? LONG : CATEGORIES}
                selected={selected}
                onToggle={toggle}
                testId="category"
              />
              <TableFilter.RangeField
                label={long ? 'Preço de venda com o desconto da promoção aplicado' : 'Preço'}
                unit="R$"
                value={price}
                onChange={setPrice}
                testId="price"
              />
            </TableFilter.Section>
          </TableFilter.Panel>
        </TableFilter.Layout>
      </TableFilter>
    </View>
  );
}

const meta: Meta<typeof Shop> = {
  title: 'Dashboards/TableFilter/Native',
  component: Shop,
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {};
export const Closed: Story = { args: { open: false } };
export const Filled: Story = { args: { keyword: 'arroz', range: { min: 5, max: 20 } } };
export const InvertedRange: Story = { args: { range: { min: 20, max: 5 } } };
export const LongText: Story = { args: { long: true, keyword: 'arroz integral orgânico tipo um pacote de cinco quilos' } };
