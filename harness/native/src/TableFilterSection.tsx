import { Button } from '@12-apps/ui/form/Button';
import { TableFilter, type TableFilterRange } from '@12-apps/ui/layout/TableFilter';
import { PT_BR_TABLE_FILTER_COPY } from '@12-apps/ui/pt-BR';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';
import { View } from 'react-native';

import { Section } from './Section';

const CATEGORIES = [
  { value: 'drinks', label: 'Bebidas', count: 12 },
  { value: 'snacks', label: 'Petiscos', count: 7 },
];

/** The filter panel in a box of fixed height, as a screen gives it: `Layout` fills its parent. */
export function TableFilterSection(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  const [keyword, setKeyword] = React.useState('');
  const [selected, setSelected] = React.useState<ReadonlySet<string>>(new Set());
  const [price, setPrice] = React.useState<TableFilterRange>({});
  return (
    <Section title="TableFilter" testID="section-table-filter">
      <Button testID="filter-trigger" onPress={() => setOpen(!open)}>Filtros</Button>
      <View style={{ height: 520 }}>
        <TableFilter copy={PT_BR_TABLE_FILTER_COPY} open={open} onOpenChange={setOpen}>
          <TableFilter.Layout>
            <TableFilter.Main>
              <Text testID="filter-applied">
                {`${keyword || '-'} | ${[...selected].join(',') || '-'} | ${price.min ?? '-'}..${price.max ?? '-'}`}
              </Text>
            </TableFilter.Main>
            <TableFilter.Panel
              ariaLabel="Filtros"
              clearTestId="filter-clear"
              onClearAll={() => {
                setKeyword('');
                setSelected(new Set());
                setPrice({});
              }}
            >
              <TableFilter.Keyword value={keyword} onChange={setKeyword} label="Palavra-chave" testId="filter-keyword" />
              <TableFilter.CheckboxField
                label="Categoria"
                options={CATEGORIES}
                selected={selected}
                onToggle={(value, checked) =>
                  setSelected((before) => new Set(checked ? [...before, value] : [...before].filter((one) => one !== value)))
                }
              />
              <TableFilter.RangeField label="Preço" value={price} onChange={setPrice} testId="filter-price" />
            </TableFilter.Panel>
          </TableFilter.Layout>
        </TableFilter>
      </View>
    </Section>
  );
}
