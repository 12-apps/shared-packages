import { Timeline, type TimelineProps } from '@12-apps/ui/data-display/Timeline';
import { Icon } from '@12-apps/ui/icons';
import * as React from 'react';

import { Section } from './Section';

const LABELS: TimelineProps['labels'] = {
  expandDetails: 'Mostrar detalhes do item',
  collapseDetails: 'Ocultar detalhes do item',
  item: (title) => `Item da linha do tempo: ${title}`,
};
const LAYOUTS: Array<Pick<TimelineProps, 'variant' | 'orientation' | 'alternating'> & { name: string }> = [
  { name: 'rail' },
  { name: 'alternating', alternating: true, variant: 'detailed' },
  { name: 'compact', variant: 'compact' },
  { name: 'horizontal', orientation: 'horizontal' },
];

export function TimelineSection(): React.JSX.Element {
  const [said, setSaid] = React.useState('Nada tocado');
  const items: TimelineProps['items'] = [
    {
      id: 'placed',
      title: 'Pedido recebido',
      description: 'Recebemos o seu pedido e já avisamos a loja',
      timestamp: '17 set 2026, 10:30',
      icon: <Icon name="CheckCircle" />,
      color: '#2e7d32',
      metadata: { Pedido: '#12345', 'Forma de pagamento': 'Cartão de crédito em três parcelas' },
      action: { label: 'Acompanhar o encaminhamento do comprovante', onClick: () => setSaid('Ação: pedido') },
    },
    { id: 'packed', title: 'Pedido separado e conferido', description: 'Tudo na caixa', timestamp: '17 set 2026, 11:05' },
    { id: 'sent', title: 'Saiu para entrega', timestamp: '17 set 2026, 14:00' },
  ];
  return (
    <Section title={`Timeline: ${said}`} testID="section-timeline">
      {LAYOUTS.map(({ name, ...layout }) => (
        <Timeline key={name} {...layout} items={items} labels={LABELS} onItemClick={({ title }) => setSaid(title)} testID={`timeline-${name}`} />
      ))}
    </Section>
  );
}
