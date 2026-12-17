import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { Dialog, DialogContent } from '../../feedback/Dialog';
import { Button } from '../../form/Button';
import { Box } from '../../layout/Box';
import { Text } from '../../typography/Text';
import type { FixedLayerEdge, FixedLayerWidth } from './FixedLayer';
import { FixedLayer } from './FixedLayer';

const meta: Meta<typeof FixedLayer> = {
  title: 'Utility/FixedLayer',
  component: FixedLayer,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A layer held to an edge of the screen while the page scrolls under it: above the content, under every Dialog and toast. It takes no room; it reports its height so the page pads its end and the last row stays visible.',
      },
    },
  },
  tags: ['autodocs', 'component:FixedLayer'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const ROWS = Array.from({ length: 30 }, (_, index) => index + 1);

/**
 * The screen's root view: as tall as the window, its column scrolling inside
 * it, so the layer holds the same edge on the web (`position: fixed`) and on
 * a device (absolute in the root view, where a native screen writes it).
 * Both Storybooks run in a browser, so the window's height is read here.
 */
const screenHeight = (): number => (typeof window === 'undefined' ? 800 : window.innerHeight);

/**
 * A kitchen-style page: a centred column of orders, the layer held to one
 * edge. The page pads the end of what it scrolls with the height the layer
 * reports (on the web `fixedLayerRoom(edge)` reads the same number in CSS),
 * so the LAST row scrolls clear of the layer.
 */
function Page({
  edge = 'bottom',
  width = 'column',
  dialog = false,
}: {
  edge?: FixedLayerEdge;
  width?: FixedLayerWidth;
  dialog?: boolean;
}): React.JSX.Element {
  const [room, setRoom] = useState(0);
  const [open, setOpen] = useState(dialog);
  return (
    <Box height={screenHeight()} width="100%" maxWidth={720} mx="auto" bg="default">
      <Box scroll flex={1} p={2} gap={1}>
        {edge === 'top' ? <Box height={room} /> : null}
        <Text variant="heading">Pedidos na cozinha</Text>
        {ROWS.map((row) => (
          <Box key={row} bg="paper" bordered radius="md" p={2} direction="row" justify="between">
            <Text>{`Pedido #${String(row)}`}</Text>
            <Text variant="caption">{row === ROWS.length ? 'Último da fila' : 'Na fila'}</Text>
          </Box>
        ))}
        {edge === 'bottom' ? <Box height={room} /> : null}
      </Box>
      <FixedLayer edge={edge} width={width} onHeightChange={setRoom} label="Desfazer o último pronto" dataTestId="fixed-layer">
        <Box bg="raised" bordered={edge === 'bottom' ? 'top' : 'bottom'} p={2} direction="row" align="center" justify="between" gap={2}>
          <Text>Pedido #12 marcado pronto</Text>
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            Desfazer
          </Button>
        </Box>
      </FixedLayer>
      <Dialog open={open} onClose={() => setOpen(false)} title="Desfazer o pronto?" closeLabel="Fechar" dataTestId="fixed-layer-dialog">
        <DialogContent>
          <Text>O pedido #12 volta para a fila. A barra fica por baixo deste diálogo.</Text>
        </DialogContent>
      </Dialog>
    </Box>
  );
}

/** The default: held to the bottom edge, as wide as the page column. */
export const BottomOfTheColumn: Story = {
  args: { children: null },
  render: () => <Page />,
};

/** The same prop on the top edge, spanning the whole screen. */
export const TopOfTheScreen: Story = {
  args: { children: null },
  render: () => <Page edge="top" width="screen" />,
};

/** A Dialog opened while the layer shows draws over it, scrim included. */
export const DialogOverTheLayer: Story = {
  args: { children: null },
  render: () => <Page dialog />,
};
