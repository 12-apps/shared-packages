import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { ScrollArea } from '@12-apps/ui/layout/ScrollArea';
import { Text } from '@12-apps/ui/typography/Text';
import { PullRefresh, PullRefreshIndicator, type PullRefreshTracker } from '@12-apps/ui/utility/PullRefresh';
import * as React from 'react';

import { Section } from './Section';

const LABELS = { pulling: 'Puxe para atualizar', armed: 'Solte para atualizar', refreshing: 'Atualizando' };
const TABLES = Array.from({ length: 20 }, (_, index) => `Mesa ${index + 1}`);

/** The web's arithmetic. A device measures its own pull and never calls it. */
const UNUSED: PullRefreshTracker = {
  begin: () => undefined,
  move: () => ({ phase: 'idle', distance: 0, claimed: false }),
  release: () => false,
  cancel: () => undefined,
};

/** A list held by a pull, refreshed by a button since a browser has no native pull, and the chip on its own. */
export function PullRefreshSection(): React.JSX.Element {
  const [refreshing, setRefreshing] = React.useState(false);
  return (
    <Section title="PullRefresh" testID="section-pull-refresh">
      <Button onClick={() => setRefreshing((now) => !now)} testID="pull-refresh-toggle">
        {refreshing ? 'Terminar' : 'Atualizar'}
      </Button>
      <PullRefresh
        refreshing={refreshing}
        onRefresh={() => setRefreshing(true)}
        labels={LABELS}
        tracker={UNUSED}
        thresholdPx={60}
        canStart={() => false}
        dataTestId="pull-refresh-status"
        indicatorTestId="pull-refresh-control"
      >
        <ScrollArea testID="pull-refresh-tables" regionLabel="Mesas" height={180}>
          {TABLES.map((table) => (
            <Box key={table} p={1.5}>
              <Text>{table}</Text>
            </Box>
          ))}
        </ScrollArea>
      </PullRefresh>
      <Box height={64} position="relative" testID="pull-refresh-chip-host">
        <PullRefreshIndicator phase="armed" status={LABELS.armed} offsetTop={12} dataTestId="pull-refresh-chip" />
      </Box>
    </Section>
  );
}
