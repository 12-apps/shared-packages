import { PULL_TO_REFRESH_MESSAGES, PWA_MESSAGES } from '@12-apps/pwa';
import { InstallInvite } from '@12-apps/pwa/react/install-invite';
import { PullToRefresh } from '@12-apps/pwa/react/pull-to-refresh';
import { ScrollArea } from '@12-apps/ui/layout/ScrollArea';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const ORDERS = Array.from({ length: 20 }, (_, index) => `Pedido ${index + 1}`);

/** A browser would answer that it has its own reload; a device always answers this. */
const always = (): boolean => true;

/** Two pulls and the invite, as a host writes them. `pwa-no-refresh-says` is the reason a device gives for the second. */
export function PwaSection(): React.JSX.Element {
  const [said, setSaid] = React.useState('');
  const [refreshes, setRefreshes] = React.useState(0);
  return (
    <Section title="PWA" testID="section-pwa">
      <Text testID="pwa-refreshes">{`Atualizações: ${refreshes}`}</Text>
      <PullToRefresh
        messages={PULL_TO_REFRESH_MESSAGES['pt-BR']}
        platform={always}
        onRefresh={() => setRefreshes((count) => count + 1)}
      >
        <ScrollArea testID="pwa-orders" regionLabel="Pedidos" height={180}>
          {ORDERS.map((order) => (
            <Box key={order} p={1.5}>
              <Text>{order}</Text>
            </Box>
          ))}
        </ScrollArea>
      </PullToRefresh>
      <PullToRefresh messages={PULL_TO_REFRESH_MESSAGES['pt-BR']} onDiagnostic={setSaid}>
        <Text testID="pwa-no-refresh">Sem o que atualizar, a lista fica como está.</Text>
      </PullToRefresh>
      <Text testID="pwa-no-refresh-says" variant="caption">
        {said}
      </Text>
      <InstallInvite what="Loja" messages={PWA_MESSAGES['pt-BR']} enabled />
    </Section>
  );
}
