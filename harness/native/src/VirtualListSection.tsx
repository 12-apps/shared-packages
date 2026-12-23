import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import { VirtualGrid, VirtualList } from '@12-apps/ui/utility/VirtualList';
import * as React from 'react';

import { Section } from './Section';

const ITEMS = Array.from({ length: 1000 }, (_, index) => ({
  id: index,
  data: `Linha ${index + 1}`,
}));
const TILES = Array.from({ length: 300 }, (_, index) => ({
  id: index,
  data: `Item ${index + 1}`,
}));

/** A thousand rows in a list 320 px tall, and three hundred tiles in a three-column grid. */
export function VirtualListSection(): React.JSX.Element {
  return (
    <Section title='VirtualList' testID='section-virtual-list'>
      <VirtualList
        dataTestId='virtual-list'
        items={ITEMS}
        height={320}
        itemHeight={40}
        renderItem={({ item, style }) => (
          <Box style={style}>
            <Text>{String(item.data)}</Text>
          </Box>
        )}
      />
      <VirtualGrid
        dataTestId='virtual-grid'
        items={TILES}
        height={320}
        columnCount={3}
        rowHeight={80}
        gap={8}
        renderItem={({ item, style }) => (
          <Box style={style}>
            <Text>{String(item.data)}</Text>
          </Box>
        )}
      />
    </Section>
  );
}
