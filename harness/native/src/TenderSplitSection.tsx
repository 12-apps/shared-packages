import {
  PT_BR_TENDER_SPLIT_COPY,
  TenderSplit,
  type TenderOption,
  type TenderSplitAnswer,
} from '@12-apps/payments-frontend/tender-split';
import { Icon } from '@12-apps/ui/icons';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

/**
 * "How was it paid?" of `@12-apps/payments-frontend/tender-split` (FUT-7240),
 * from the PUBLISHED tarball: Metro takes its native build, drawn by
 * `@12-apps/ui`'s native pieces, with the web build's arithmetic and words.
 */
type Tender = 'CASH' | 'CREDIT' | 'PIX';

const TENDERS: TenderOption<Tender>[] = [
  { id: 'CASH', label: 'Dinheiro', icon: <Icon name="LocalAtmOutlined" color="primary" />, givesChange: true },
  { id: 'CREDIT', label: 'Crédito', icon: <Icon name="CreditCardOutlined" color="primary" />, givesChange: false },
  { id: 'PIX', label: 'Pix', icon: <Icon name="QrCode" color="primary" />, givesChange: false },
];

export function TenderSplitSection(): React.JSX.Element {
  const [answer, setAnswer] = React.useState<TenderSplitAnswer<Tender> | null>(null);
  return (
    <Section title="Tender split: how was it paid" testID="section-tender-split">
      <TenderSplit
        tenders={TENDERS}
        totalCents={10000}
        copy={PT_BR_TENDER_SPLIT_COPY}
        locale="pt-BR"
        currency="BRL"
        onConfirm={setAnswer}
        onCancel={() => setAnswer(null)}
      />
      <Text testID="tender-split-answer">{answer === null ? 'none' : JSON.stringify(answer)}</Text>
    </Section>
  );
}
