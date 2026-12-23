import React from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { Button } from './components/form/Button/Button.native';
import { Menubar, MenubarGroup, MenubarSeparator } from './components/form/Menubar/index.native';
import { ContextMenu } from './components/navigation/ContextMenu/index.native';
import { Icon } from './icons/Icon.native';
import { useUiTheme } from './provider/use-ui-theme.native';

export default { title: 'zzGate', parameters: { layout: 'fullscreen' }, tags: ['native-skip'] };
const Page = ({ children }: { children: React.ReactNode }) => {
  const t = useUiTheme();
  return <View style={{ minHeight: '100vh' as never, backgroundColor: t.palette.background.default, paddingVertical: 12, gap: 12 }}>{children}</View>;
};
const Cap = ({ children }: { children: string }) => { const t = useUiTheme(); return <Text style={{ color: t.palette.text.secondary, fontSize: 12, paddingHorizontal: 12 }}>{children}</Text>; };
const act = (n: string) => () => { (window as never as { log: string[] }).log = [...((window as never as { log?: string[] }).log ?? []), n]; };
const rows = [
  { id: 'h', label: 'Pedido 1042', type: 'header' as const },
  { id: 'e', label: 'Editar pedido', icon: <Icon name="Edit" />, shortcut: 'Ctrl+E', onClick: act('edit') },
  { id: 'c', label: 'Concluir a entrega', color: 'success' as const, onClick: act('done') },
  { id: 'l', label: 'Transferir os itens selecionados para a mesa da varanda do restaurante', icon: <Icon name="ArrowForward" />, onClick: act('long') },
  { id: 'n', label: 'Reabrir (sem permissão)', disabled: true, onClick: act('disabled') },
  { id: 'd', label: '', type: 'divider' as const },
  { id: 'x', label: 'Excluir pedido', icon: <Icon name="Delete" />, dangerous: true, onClick: act('delete') },
];
const Triggers = ({ variant, size }: { variant?: 'default' | 'glass' | 'dark'; size?: 'sm' | 'lg' }) => {
  const [note, setNote] = React.useState('');
  return (
    <Page>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 }}>
        <ContextMenu items={rows} variant={variant} size={size} testID="left"><Button onPress={act('press-left')}>Pedido 1042</Button></ContextMenu>
        <ContextMenu items={rows} variant={variant} size={size} testID="right"><Button variant="outline" onPress={act('press-right')}>Mesa 4</Button></ContextMenu>
      </View>
      <ContextMenu items={rows} variant={variant} size={size} testID="text">Toque e segure este texto para ver as opções do pedido</ContextMenu>
      <ContextMenu items={rows} testID="field"><View style={{ padding: 12 }}><TextInput aria-label="Nota" value={note} onChangeText={setNote} style={{ borderWidth: 1, padding: 8, backgroundColor: 'white' }} /></View></ContextMenu>
      <ContextMenu items={rows} disabled testID="off"><Button variant="ghost" onPress={act('press-off')}>Sem menu</Button></ContextMenu>
      <ContextMenu items={[]} testID="none"><Button variant="ghost">Menu vazio</Button></ContextMenu>
    </Page>
  );
};
export const ContextMenuDefault = () => <Triggers />;
export const ContextMenuGlass = () => <Triggers variant="glass" size="sm" />;
export const ContextMenuDark = () => <Triggers variant="dark" size="lg" />;

const bar = [
  { id: 'arquivo', label: 'Arquivo', icon: <Icon name="Save" />, children: [
    { id: 'novo', label: 'Novo pedido', shortcut: 'Ctrl+N', icon: <Icon name="Add" />, action: act('novo') },
    { id: 'imp', label: 'Imprimir o resumo do fechamento do caixa de hoje', action: act('imp') },
    { id: 'dv', label: '', divider: true },
    { id: 'exp', label: 'Exportar', disabled: true, action: act('exp') },
  ] },
  { id: 'editar', label: 'Editar', children: [{ id: 'desf', label: 'Desfazer', shortcut: 'Ctrl+Z', action: act('desf') }] },
  { id: 'line', label: '', divider: true },
  { id: 'rel', label: 'Relatórios', disabled: true },
  { id: 'ajuda', label: 'Ajuda', action: act('ajuda') },
];
const V = ['default', 'glass', 'gradient', 'elevated', 'minimal', 'bordered'] as const;
const C = ['neutral', 'primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;
export const MenubarVariants = () => <Page>{V.map((v) => <React.Fragment key={v}><Cap>{v}</Cap><Menubar ariaLabel={`Menu ${v}`} items={bar} variant={v} elevation={v === 'elevated' ? 8 : undefined} logo="Acme" endContent={<Text>v2</Text>} /></React.Fragment>)}</Page>;
export const MenubarColors = () => <Page>{C.map((c) => <Menubar key={c} ariaLabel={`Menu ${c}`} items={bar} color={c} logo={c} />)}{C.map((c) => <Menubar key={`g${c}`} ariaLabel={`Mistura ${c}`} items={bar} color={c} variant="gradient" gradient logo={c} />)}</Page>;
export const MenubarSizes = () => <Page>{(['xs', 'sm', 'md', 'lg', 'xl'] as const).map((s) => <Menubar key={s} ariaLabel={`Menu ${s}`} items={bar} size={s} logo={s} />)}</Page>;
export const MenubarStates = () => (
  <Page>
    <Cap>loading</Cap><Menubar ariaLabel="Carregando" items={bar} loading logo="Acme" endContent={<Text>v2</Text>} />
    <Cap>disabled</Cap><Menubar ariaLabel="Desligado" items={bar} disabled logo="Acme" />
    <Cap>glow, transparent</Cap><Menubar ariaLabel="Brilho" items={bar} glow /><Menubar ariaLabel="Transparente" items={bar} transparent />
    <Cap>as wide as its content</Cap><Menubar ariaLabel="Justo" items={bar.slice(1, 2)} fullWidth={false} />
    <Cap>empty</Cap><Menubar ariaLabel="Vazio" items={[]} />
    <Cap>field at the end</Cap><Menubar ariaLabel="Com busca" items={bar.slice(0, 2)} endContent={<TextInput aria-label="Buscar" defaultValue="mesa quatro" style={{ borderWidth: 1, padding: 6, backgroundColor: 'white', width: 140 }} />} />
    <Cap>groups</Cap>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}><MenubarGroup label="Grupo" items={bar[0]!.children!} testID="grupo" /><MenubarSeparator /><MenubarGroup label="Desligado" disabled items={bar} /></View>
  </Page>
);
export const LoadingEnds = () => <Page><Menubar ariaLabel="Carregando" items={bar} loading logo="Acme" endContent={<Text>v2</Text>} /><Menubar ariaLabel="Texto" items={bar} loading logo="Acme" endContent="v2" /></Page>;
export const MenubarVertical = () => <Page><Menubar ariaLabel="Lateral" orientation="vertical" items={bar} logo="Acme" endContent={<Text>v2</Text>} fullWidth={false} /><Menubar ariaLabel="Lateral cheia" orientation="vertical" color="primary" items={bar} /></Page>;
export const InAPage = () => <ScrollView style={{ height: 400 }}><Page><Menubar ariaLabel="Principal" items={bar} /><View style={{ height: 900 }} /></Page></ScrollView>;
