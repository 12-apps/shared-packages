import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import * as React from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Resizable, RESIZABLE_LABELS, type ResizableProps } from './index.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

const labels = RESIZABLE_LABELS['pt-BR'];

/** The page a shop would put the box on: it paints its own surface, light or dark. */
function Page({ children, row = false }: { children: React.ReactNode; row?: boolean }): React.JSX.Element {
  const { palette } = useUiTheme();
  return (
    <View style={{ padding: 16, backgroundColor: palette.background.default, flexDirection: row ? 'row' : 'column' }}>{children}</View>
  );
}

function Panel({ title, ...props }: Omit<ResizableProps, 'children'> & { title: string }): React.JSX.Element {
  const { palette } = useUiTheme();
  const [size, setSize] = React.useState({ width: props.width ?? 200, height: props.height ?? 140 });
  return (
    <Resizable testID="painel" labels={labels} {...props} {...size} onResize={(width, height) => setSize({ width, height })}>
      <View style={{ flex: 1, padding: 12, backgroundColor: palette.background.paper }}>
        <Text style={{ color: palette.text.primary, fontSize: 16 }}>{title}</Text>
        <Text testID="tamanho" style={{ color: palette.text.secondary, fontSize: 14 }}>{`${Math.round(size.width)} × ${Math.round(size.height)}`}</Text>
      </View>
    </Resizable>
  );
}

const meta: Meta<typeof Panel> = {
  title: 'Layout/Resizable/Native',
  component: Panel,
  parameters: { layout: 'fullscreen' },
  tags: ['component:Resizable'],
};

export default meta;
type Story = StoryObj<typeof Panel>;

/** The three handles a box has when nothing is said. */
export const Corner: Story = {
  render: () => (
    <Page>
      <Panel title="Resumo do pedido" width={200} height={140} maxWidth={400} />
    </Page>
  ),
};

/** Every place a handle can be. */
export const EveryHandle: Story = {
  render: () => (
    <Page>
      <Panel
        title="Mapa da loja"
        width={180}
        height={140}
        handles={['top', 'right', 'bottom', 'left', 'topRight', 'bottomRight', 'bottomLeft', 'topLeft']}
      />
    </Page>
  ),
};

/** Two boxes side by side: no touch area lies over the neighbour. */
export const SideBySide: Story = {
  render: () => (
    <Page row>
      <Panel testID="esquerda" title="Itens" variant="horizontal" width={90} height={160} />
      <Panel testID="direita" title="Total" variant="horizontal" width={90} height={160} />
    </Page>
  ),
};

/** A handle inside a page that scrolls. */
export const InAScrollingPage: Story = {
  render: () => (
    <Page>
      <ScrollView testID="pagina" style={{ height: 320 }}>
        <Panel title="Observações" variant="vertical" width={240} height={160} />
        <View style={{ height: 600 }} />
      </ScrollView>
    </Page>
  ),
};

export const Disabled: Story = {
  render: () => (
    <Page>
      <Panel title="Tamanho travado" disabled />
    </Page>
  ),
};
