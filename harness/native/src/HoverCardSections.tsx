import { HoverCard } from '@12-apps/ui/data-display/HoverCard';
import { InteractiveTooltip } from '@12-apps/ui/data-display/InteractiveTooltip';
import { Button } from '@12-apps/ui/form/Button';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

/** A button that runs its own press and opens a card with a button inside. */
export function HoverCardSection(): React.JSX.Element {
  const [presses, setPresses] = React.useState(0);
  const [orders, setOrders] = React.useState(0);
  return (
    <Section title="HoverCard" testID="section-hover-card">
      <HoverCard
        testID="hover-card"
        loadingText="Carregando…"
        title="Mesa 4"
        showArrow
        trigger={<Button onClick={() => setPresses(presses + 1)}>Ver mesa 4</Button>}
      >
        <Button testID="hover-card-order" onClick={() => setOrders(orders + 1)}>
          Lançar pedido
        </Button>
      </HoverCard>
      <Text testID="hover-card-done">{`Toques: ${presses}, pedidos: ${orders}`}</Text>
    </Section>
  );
}

/** A figure that a press explains. */
export function InteractiveTooltipSection(): React.JSX.Element {
  const [pinned, setPinned] = React.useState('nada');
  return (
    <Section title="InteractiveTooltip" testID="section-interactive-tooltip">
      <InteractiveTooltip
        testID="interactive-tooltip"
        hoverContent="95,2%"
        pinnedContent="60 erros em 1.247 pedidos"
        onPin={() => setPinned('fixado')}
        onUnpin={() => setPinned('solto')}
      >
        <Text>Terça: 95,2%</Text>
      </InteractiveTooltip>
      <Text testID="interactive-tooltip-done">{`Aviso: ${pinned}`}</Text>
    </Section>
  );
}
