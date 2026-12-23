import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';

import { Button } from '../../form/Button';
import { Box } from '../../layout/Box';
import { ScrollArea } from '../../layout/ScrollArea';
import { Text } from '../../typography/Text';
import type { PullRefreshPhase } from './index';
import { PullRefresh, PullRefreshIndicator } from './index';
import { LABELS, pullTracker, THRESHOLD } from './PullRefresh.fixtures';

const meta: Meta<typeof PullRefresh> = {
  title: 'Utility/PullRefresh',
  component: PullRefresh,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Pull the page down to refresh it. The host owns the refresh: it sets `refreshing` when `onRefresh` is called and clears it at the end. On a device the platform draws its own pull and spinner.',
      },
    },
  },
  tags: ['autodocs', 'component:PullRefresh'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const ORDERS = Array.from({ length: 12 }, (_, index) => index + 1);

/** The button stands in for the pull where there is no touch screen. */
function Orders({ startRefreshing = false }: { startRefreshing?: boolean }) {
  const [refreshing, setRefreshing] = React.useState(startRefreshing);
  const [tracker] = React.useState(pullTracker);
  return (
    <PullRefresh
      refreshing={refreshing}
      onRefresh={() => setRefreshing(true)}
      labels={LABELS}
      tracker={tracker}
      thresholdPx={THRESHOLD}
      canStart={() => true}
      dataTestId="pull"
      indicatorTestId="pull-chip"
    >
      <Box direction="column" gap={2} p={2} bg="default">
        <Button onClick={() => setRefreshing(!refreshing)}>{refreshing ? 'End the refresh' : 'Refresh'}</Button>
        <ScrollArea regionLabel="Orders" height={360} width="100%">
          {ORDERS.map((order) => (
            <Text key={order} as="p">{`Order ${order}`}</Text>
          ))}
        </ScrollArea>
      </Box>
    </PullRefresh>
  );
}

export const Default: Story = { render: () => <Orders /> };

export const Refreshing: Story = { render: () => <Orders startRefreshing /> };

/** The chip as a host that follows the finger itself paints it. */
function Chip({ phase, distance }: { phase: PullRefreshPhase; distance: number }) {
  const paint = React.useCallback(
    (node: HTMLDivElement | null) => {
      node?.style.setProperty('--pwa-ptr-y', `${distance}px`);
      node?.style.setProperty('--pwa-ptr-opacity', String(Math.min(1, distance / THRESHOLD)));
      node?.style.setProperty('--pwa-ptr-progress', String(Math.min(1, distance / THRESHOLD)));
    },
    [distance],
  );
  return (
    <Box height={160} bg="default">
      <PullRefreshIndicator ref={paint} phase={phase} status={phase === 'idle' ? '' : LABELS[phase]} dataTestId="chip" />
    </Box>
  );
}

export const IndicatorPulling: Story = { render: () => <Chip phase="pulling" distance={42} /> };
export const IndicatorArmed: Story = { render: () => <Chip phase="armed" distance={THRESHOLD} /> };
export const IndicatorRefreshing: Story = { render: () => <Chip phase="refreshing" distance={THRESHOLD} /> };
