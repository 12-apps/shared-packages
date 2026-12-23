import { Button } from '@12-apps/ui/form/Button';
import { PickerSheet } from '@12-apps/ui/form/PickerSheet';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const CATEGORIES = [
  { id: 'drinks', label: 'Bebidas' },
  { id: 'juices', label: 'Sucos', meta: 'Bebidas › Sucos', indent: 1 },
  { id: 'acai', label: 'Açaí', meta: 'Sobremesas › Açaí', indent: 1 },
];

/** A caller that closes the sheet on a pick: the sheet itself only reports it. */
export function PickerSheetSection(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  const [picked, setPicked] = React.useState('');
  return (
    <Section title="PickerSheet" testID="section-picker-sheet">
      <Button onClick={() => setOpen(true)} testID="picker-sheet-open">
        Escolher categoria
      </Button>
      <Text testID="picker-sheet-value">{`Escolhida: ${picked}`}</Text>
      <PickerSheet
        open={open}
        onClose={() => setOpen(false)}
        onPick={(id) => {
          setPicked(id);
          setOpen(false);
        }}
        title="Categoria"
        searchPlaceholder="Buscar categoria"
        searchLabel="Buscar categoria"
        closeLabel="Fechar"
        items={CATEGORIES.map((item) => ({ ...item, selected: item.id === picked }))}
        dataTestId="picker-sheet"
      />
    </Section>
  );
}
