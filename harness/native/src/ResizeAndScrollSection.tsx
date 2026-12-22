import { Box } from '@12-apps/ui/layout/Box';
import { Resizable, RESIZABLE_LABELS } from '@12-apps/ui/layout/Resizable';
import { ScrollArea } from '@12-apps/ui/layout/ScrollArea';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const ORDERS = Array.from({ length: 20 }, (_, index) => `Pedido ${index + 1}`);

/** A box dragged by its right edge, and a short list that scrolls inside the page and goes back to its top. */
export function ResizeAndScrollSection(): React.JSX.Element {
  const [size, setSize] = React.useState({ width: 200, height: 120 });
  return (
    <Section title="Resizable and ScrollArea" testID="section-resize-and-scroll">
      <Resizable
        testID="resize-box"
        labels={RESIZABLE_LABELS['pt-BR']}
        handles={['right']}
        minWidth={120}
        maxWidth={260}
        width={size.width}
        height={size.height}
        onResize={(width, height) => setSize({ width, height })}
      >
        <Box p={2}>
          <Text testID="resize-size">{`${Math.round(size.width)} x ${Math.round(size.height)}`}</Text>
        </Box>
      </Resizable>
      <ScrollArea testID="scroll-orders" regionLabel="Pedidos" height={180} scrollToTopButton scrollToTopLabel="Voltar ao início">
        {ORDERS.map((order) => (
          <Box key={order} p={1.5}>
            <Text>{order}</Text>
          </Box>
        ))}
      </ScrollArea>
    </Section>
  );
}
