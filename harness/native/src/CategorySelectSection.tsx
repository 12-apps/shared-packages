import { CategorySelect } from '@12-apps/ui/form/CategorySelect';
import { PT_BR_CATEGORY_SELECT_COPY } from '@12-apps/ui/pt-BR';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const OPTIONS = [
  { id: 'drinks', name: 'Bebidas' },
  { id: 'juices', name: 'Sucos', parentId: 'drinks' },
  { id: 'waters', name: 'Águas', parentId: 'drinks' },
  { id: 'desserts', name: 'Sobremesas' },
  { id: 'acai', name: 'Açaí', parentId: 'desserts' },
  { id: 'sauces', name: 'Molhos especiais da casa para massas longas e recheadas' },
  { id: 'breads', name: 'Pães de fermentação natural assados no forno a lenha' },
];

/** A caller that writes down what it is told: a draft is not told until Aplicar. */
export function CategorySelectSection(): React.JSX.Element {
  const [ids, setIds] = React.useState<string[]>([]);
  return (
    <Section title="CategorySelect" testID="section-category-select">
      <CategorySelect
        mode="multi"
        copy={PT_BR_CATEGORY_SELECT_COPY}
        label="Categorias"
        options={OPTIONS}
        value={ids}
        onChange={setIds}
        fullWidth
        dataTestId="category-select"
      />
      <Text testID="category-select-value">{`Aplicadas: ${ids.join(', ') || '-'}`}</Text>
    </Section>
  );
}
