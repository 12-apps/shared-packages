import { ShareBar } from '@12-apps/ui/data-display/ShareBar';
import { Box } from '@12-apps/ui/layout/Box';
import * as React from 'react';

import { Section } from './Section';

const PAYMENTS = [
  { key: 'pix', label: 'Pix', value: 4500 },
  { key: 'card', label: 'Cartão', value: 3500 },
  { key: 'cash', label: 'Dinheiro', value: 1800 },
  { key: 'voucher', label: 'Vale-refeição', value: 200 },
];

const LONG = [
  { key: 'long', label: 'Cartão de crédito parcelado em doze vezes', value: 9 },
  { key: 'pix', label: 'Pix', value: 1 },
];

/** The bar measures itself and writes a percent only where it fits; the narrow one has a name longer than its row. */
export function ShareBarSection(): React.JSX.Element {
  return (
    <Section title="ShareBar" testID="section-share-bar">
      <ShareBar
        segments={PAYMENTS}
        label="Vendas por forma de pagamento"
        formatValue={(value) => `R$ ${value}`}
        dataTestId="share-bar-payments"
      />
      <Box width={200} testID="share-bar-narrow-box">
        <ShareBar
          segments={LONG}
          label="Vendas por forma de pagamento, em pouco espaço"
          formatValue={() => 'R$ 1.234.567,89'}
          dataTestId="share-bar-narrow"
        />
      </Box>
    </Section>
  );
}
