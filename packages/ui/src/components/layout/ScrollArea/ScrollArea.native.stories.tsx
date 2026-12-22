import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import * as React from 'react';
import { Text, TextInput, View, type ScrollView } from 'react-native';

import { ScrollArea } from './index.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

const TOP = { scrollToTopButton: true, scrollToTopLabel: 'Voltar ao início' } as const;

/** The page a shop would put the area on: it paints its own surface, light or dark. */
function Page({ children, height }: { children: React.ReactNode; height?: number }): React.JSX.Element {
  const { palette } = useUiTheme();
  return <View style={{ padding: 16, gap: 16, height, backgroundColor: palette.background.default }}>{children}</View>;
}

function Line({ children, width }: { children: string; width?: number }): React.JSX.Element {
  const { palette } = useUiTheme();
  return (
    <View style={{ width, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderColor: palette.divider, backgroundColor: palette.background.paper }}>
      <Text style={{ color: palette.text.primary, fontSize: 16 }}>{children}</Text>
    </View>
  );
}

const items = (count: number, width?: number): React.JSX.Element[] =>
  Array.from({ length: count }, (_, index) => <Line key={index} width={width}>{`Item ${index + 1} do pedido`}</Line>);

function Field({ label }: { label: string }): React.JSX.Element {
  const { palette } = useUiTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: palette.text.primary, fontSize: 14 }}>{label}</Text>
      <TextInput aria-label={label} style={{ minHeight: 44, padding: 12, borderWidth: 1, borderRadius: 8, borderColor: palette.text.secondary, color: palette.text.primary, fontSize: 16 }} />
    </View>
  );
}

/** Scrolled down once laid out, to show what only a scrolled area shows. */
function Scrolled(props: { variant: 'default' | 'glass'; label: string }): React.JSX.Element {
  const scrollRef = React.useRef<ScrollView>(null);
  return (
    <ScrollArea
      {...TOP}
      regionLabel={props.label}
      variant={props.variant}
      height={220}
      scrollRef={scrollRef}
      onResize={() => scrollRef.current?.scrollTo({ y: 160, animated: false })}
    >
      {items(20)}
    </ScrollArea>
  );
}

const meta: Meta<typeof ScrollArea> = {
  title: 'Layout/ScrollArea/Native',
  component: ScrollArea,
  parameters: { layout: 'fullscreen' },
  tags: ['component:ScrollArea'],
};

export default meta;
type Story = StoryObj<typeof ScrollArea>;

/** The way back to the top, solid and glass. */
export const BackToTop: Story = {
  render: () => (
    <Page>
      <Scrolled variant="default" label="Itens do pedido" />
      <Scrolled variant="glass" label="Itens entregues" />
    </Page>
  ),
};

/** A full-height area between a header and a footer takes the room they leave. */
export const FullScreen: Story = {
  render: () => (
    <Page height={560}>
      <Line>Resumo do pedido</Line>
      <ScrollArea regionLabel="Itens do pedido">{items(20)}</ScrollArea>
      <Line>Total: R$ 128,00</Line>
    </Page>
  ),
};

export const Sideways: Story = {
  render: () => (
    <Page>
      <ScrollArea regionLabel="Lojas" orientation="horizontal" contentPadding={1}>
        <View style={{ flexDirection: 'row', gap: 8 }}>{items(8, 180)}</View>
      </ScrollArea>
      <ScrollArea regionLabel="Tabela de preços" orientation="both" height={240}>
        {items(12, 1400)}
      </ScrollArea>
    </Page>
  ),
};

/** An area in an area, each scrolling its own way. */
export const Nested: Story = {
  render: () => (
    <Page>
      <ScrollArea regionLabel="Pedido" height={400}>
        {items(3)}
        <ScrollArea regionLabel="Adicionais" height={140}>{items(10)}</ScrollArea>
        {items(8)}
      </ScrollArea>
    </Page>
  ),
};

export const States: Story = {
  render: () => (
    <Page>
      <ScrollArea regionLabel="Carregando itens" height={150} loading>{items(6)}</ScrollArea>
      <ScrollArea regionLabel="Itens travados" height={150} disabled>{items(6)}</ScrollArea>
      <ScrollArea regionLabel="Lista vazia" height={220} emptyContent="Nenhum item no pedido">{null}</ScrollArea>
    </Page>
  ),
};

/** Fields for a soft keyboard to open over. */
export const Form: Story = {
  render: () => (
    <Page height={560}>
      <ScrollArea regionLabel="Dados da entrega" contentPadding={1}>
        <View style={{ gap: 16 }}>
          {['Nome', 'Telefone', 'Rua', 'Número', 'Bairro', 'Complemento', 'Referência', 'Observações'].map((label) => (
            <Field key={label} label={label} />
          ))}
        </View>
      </ScrollArea>
    </Page>
  ),
};
