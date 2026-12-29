import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { Dialog, DialogContent } from '../../feedback/Dialog';
import { Button } from '../../form/Button';
import { AppFrame } from '../../layout/AppFrame';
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
  appBar = false,
}: {
  edge?: FixedLayerEdge;
  width?: FixedLayerWidth;
  dialog?: boolean;
  /** Written in an `AppFrame.Column` ending in a docked bottom bar, as the admin shell is. */
  appBar?: boolean;
}): React.JSX.Element {
  const [room, setRoom] = useState(0);
  const [open, setOpen] = useState(dialog);
  const page = (
    <>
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
      <FixedLayer edge={edge} width={width} surface="raised" onHeightChange={setRoom} label="Desfazer o último pronto" dataTestId="fixed-layer">
        <Box bordered={edge === 'bottom' ? 'top' : 'bottom'} p={2} direction="row" align="center" justify="between" gap={2}>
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
    </>
  );
  return (
    <Box height={screenHeight()} width="100%" maxWidth={720} mx="auto" bg="default" direction={appBar ? 'column' : undefined}>
      {appBar ? (
        <AppFrame.Column bottomInset={`${String(APP_BAR_HEIGHT)}px`} bottomBar={{ docked: true }} dataTestId="fixed-layer-column">
          {page}
          <Box height={APP_BAR_HEIGHT} bg="paper" bordered="top" direction="row" align="center" justify="around" dataTestId="fixed-layer-app-bar">
            <Text>Pedidos</Text>
            <Text>Cozinha</Text>
            <Text>Mais</Text>
          </Box>
        </AppFrame.Column>
      ) : (
        page
      )}
    </Box>
  );
}

/** The docked bar's height the story's column publishes as its `--app-bottom-inset` (a sketch of a bar: it pads no safe area of its own). */
const APP_BAR_HEIGHT = 56;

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

/**
 * A notice drawn in place, level with a Dialog: `disablePortal` keeps it in the
 * page's own tree and `layer="modal"` lifts it over the app's bars.
 */
export const InPlaceAtTheModalLayer: Story = {
  args: { children: null },
  render: () => (
    <Box height={screenHeight()} width="100%" maxWidth={720} mx="auto" bg="default" p={2} gap={1}>
      <Text variant="heading">Pedidos na cozinha</Text>
      <Text>O aviso fica por cima das barras do app.</Text>
      <FixedLayer layer="modal" disablePortal surface="raised" label="Instalar o app" dataTestId="fixed-layer">
        <Box bordered="top" p={2}>
          <Text>Instale o app para receber os pedidos.</Text>
        </Box>
      </FixedLayer>
    </Box>
  ),
};

/** A card off the screen's edge: `margin` is outside its box, so the page shows there and takes the taps. */
export const CardOffTheEdge: Story = {
  args: { children: null },
  render: () => (
    <Box height={screenHeight()} width="100%" maxWidth={720} mx="auto" bg="default" p={2} gap={1}>
      <Text variant="heading">Pedidos na cozinha</Text>
      <Text>O cartão não encosta na borda da tela.</Text>
      <FixedLayer width="screen" margin={1.5} surface="raised" label="Instalar o app" dataTestId="fixed-layer">
        <Box bordered p={2}>
          <Text>Instale o app para receber os pedidos.</Text>
        </Box>
      </FixedLayer>
    </Box>
  ),
};

/** A notice under the page's header: `offset` stands it off the top, `maxWidth` centres it, and it is level with a toast. */
export const NoticeUnderTheHeader: Story = {
  args: { children: null },
  render: () => (
    <Box height={screenHeight()} width="100%" bg="default" gap={1}>
      <Box height={64} bg="paper" bordered="bottom" p={2}>
        <Text>Cabeçalho</Text>
      </Box>
      <FixedLayer
        edge="top"
        width="screen"
        margin={2}
        offset={9.5}
        offsetVar="--story-notice-top"
        maxWidth="px(440)"
        radius="px(12)"
        surface="paper"
        layer="snackbar"
        label="Aviso"
        dataTestId="fixed-layer"
      >
        <Box p={2}>
          <Text>Não foi possível entrar. Confira os dados.</Text>
        </Box>
      </FixedLayer>
    </Box>
  ),
};

/** In the app's shell: the layer stands ON the column's docked bottom bar, never over it. */
export const OnTheAppBar: Story = {
  args: { children: null },
  render: () => <Page appBar />,
};
