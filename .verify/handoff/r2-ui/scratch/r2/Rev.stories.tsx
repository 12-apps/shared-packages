import * as React from 'react';
import { Animated, ScrollView, View } from 'react-native';
import { Popover } from '../../src/components/data-display/Popover/Popover.native';
import { Tooltip } from '../../src/components/data-display/Tooltip/index.native';
import { AlertDialog } from '../../src/components/data-display/AlertDialog/AlertDialog.native';
import { Sheet } from '../../src/components/data-display/Sheet/Sheet.native';
import { Drawer, DrawerContent } from '../../src/components/layout/Drawer/index.native';
import { Dialog, DialogActions, DialogContent } from '../../src/components/feedback/Dialog/index.native';
import { ModalStackProvider, StackedModal } from '../../src/components/feedback/StackedModal/index.native';
import { UsableModal } from '../../src/components/feedback/UsableModal/UsableModal.native';
import { ToastProvider, useToast } from '../../src/components/feedback/Toast/Toast.native';
import * as ToastMod from '../../src/components/feedback/Toast/index.native';
import { Autocomplete } from '../../src/components/form/Autocomplete/index.native';
import { CreatableSelect } from '../../src/components/form/CreatableSelect/index.native';
import { Select } from '../../src/components/form/Select/index.native';
import { Button } from '../../src/components/form/Button/Button.native';
import { ContextMenu } from '../../src/components/navigation/ContextMenu/index.native';
import { DropdownMenu } from '../../src/components/navigation/DropdownMenu/index.native';
import { Portal } from '../../src/components/utility/Portal/Portal.native';
import { Box } from '../../src/components/layout/Box/Box.native';
import { Text } from '../../src/components/typography/Text/Text.native';
import { UiProvider } from '../../src/provider/UiProvider.native';
import { createUiTheme } from '../../src/tokens/theme';
export default { title: 'Rev/Scratch', parameters: { layout: 'fullscreen' } };
const L: string[] = ((globalThis as any).__log = []);
const UNDER = { vertical: 'bottom', horizontal: 'left' } as const;
const LONG = 'O estoque deste produto acabou enquanto o pedido era montado. Confira com a cozinha antes de confirmar a quantidade com o cliente.';
const F = ['Abacate', 'Abacaxi', 'Acerola', 'Banana', 'Batata', 'Caju'];
const opts = F.map((label) => ({ value: label, label })); const items = F.map((label) => ({ id: label, label })); const noop = () => undefined;
const Container: any = (ToastMod as any).ToastContainer;
const dark = createUiTheme({ mode: 'dark' });
function Ac() { const [v, s] = React.useState(''); return <Autocomplete copy={{ loading: 'x', noResults: 'y', placeholder: 'Produto' }} suggestions={items} value={v} onChange={s} />; }
function Pop() { const [a, setA] = React.useState<View | null>(null); const [o, s] = React.useState(false); return <><Box ref={setA} align="start"><Button onClick={() => s(true)}>Abrir</Button></Box><Popover open={o} onClose={() => s(false)} anchorEl={a} anchorOrigin={UNDER} aria-label="p"><Box p={2}>{F.map((f) => <Text key={f}>{f}</Text>)}</Box></Popover></>; }
function Por() { const [o, s] = React.useState(false); return <><Button onClick={() => s(true)}>Abrir</Button>{o ? <Portal><View testID="caller" style={{ position: 'absolute', left: 20, top: 100, width: 360, height: 400, backgroundColor: 'gold' }}>{F.map((f) => <Text key={f}>{f}</Text>)}</View></Portal> : null}</>; }
function Tor() { const t = useToast(); return <Button onClick={() => t.addToast({ message: 'Abacate', variant: 'success', duration: 60000 } as any)}>Abrir</Button>; }
function Note({ a, open, keepMounted }: any) { return <Popover nonModal {...(keepMounted ? { keepMounted: true } : null)} open={open} anchorEl={a} anchorOrigin={UNDER} variant="bare" maxWidth={260} paperStyle={{ marginTop: 8 }}><Box bg="paper" bordered borderColor="warning" radius="lg" p={2}><Text>{LONG}</Text></Box></Popover>; }
function InMenu() { const [a, setA] = React.useState<View | null>(null); return <View ref={setA} testID="anchor"><Text>Item com aviso</Text><Note a={a} open /></View>; }
const layerOf = (k: string): React.ReactNode => ({
  autocomplete: <Ac />, creatable: <CreatableSelect label="Marca" options={opts} value={null} onChange={noop} createOptionLabel={(i: string) => i} />,
  select: <Select label="Fruta" options={opts} value="" onChange={noop} />, dropdown: <DropdownMenu items={items} trigger={<Button>Abrir</Button>} />,
  context: <ContextMenu items={items}><Text>Linha com menu</Text></ContextMenu>, popover: <Pop />, portal: <Por />, toast: <Tor />,
  tooltip: <Tooltip title="Abacate: uma dica comprida que desce por cima do aviso aberto logo abaixo, com texto bastante para isso"><Text>Ajuda</Text></Tooltip>,
  menunote: <DropdownMenu items={[{ id: 'row', label: '', component: <InMenu /> }] as any} trigger={<Button>Abrir</Button>} />,
  menuicon: <DropdownMenu items={[{ id: 'row', label: 'Item', icon: <InMenu /> }] as any} trigger={<Button>Abrir</Button>} />,
  contextnote: <ContextMenu items={[{ id: 'row', label: 'Item', icon: <InMenu /> }] as any}><Text>Linha com menu</Text></ContextMenu>,
} as Record<string, React.ReactNode>)[k] ?? null;
function Wrap({ nest, children }: any) {
  const x = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => { if (nest !== 'anim') return; const l = Animated.loop(Animated.sequence([Animated.timing(x, { toValue: 120, duration: 900, useNativeDriver: false }), Animated.timing(x, { toValue: 0, duration: 900, useNativeDriver: false })])); l.start(); return () => l.stop(); }, [nest, x]);
  if (nest === 'v') return <ScrollView testID="inner" style={{ height: 180, borderWidth: 1 }}><View style={{ height: 60 }} />{children}<View style={{ height: 500 }} /></ScrollView>;
  if (nest === 'h') return <ScrollView testID="inner" horizontal style={{ width: 260, borderWidth: 1 }}><View style={{ width: 40 }} />{children}<View style={{ width: 700, height: 80 }} /></ScrollView>;
  if (nest === 'zoom') return <View style={{ transform: [{ scale: 1.5 }], transformOrigin: 'left top' } as any}>{children}</View>;
  if (nest === 'zoomcss') return <View style={{ zoom: 1.5 } as any}>{children}</View>;
  if (nest === 'anim') return <Animated.View style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>;
  return children;
}
function Body({ keepMounted, start, pre = 0, post = 40, themed, nest, layer, tall, toastIn }: any) {
  const [a, setA] = React.useState<View | null>(null); const [open, setOpen] = React.useState(!!start);
  (globalThis as any).__notice = setOpen;
  const T = ({ children }: any) => (themed ? <UiProvider theme={dark}>{children}</UiProvider> : children);
  const note = <Note a={a} open={open} keepMounted={keepMounted} />;
  return (
    <Box gap={2}>
      {Array.from({ length: pre }, (_, i) => <Text key={i}>{`Antes ${i}`}</Text>)}
      {layerOf(layer)}
      <Wrap nest={nest}><View ref={setA} testID="anchor" style={{ alignSelf: 'flex-start', height: tall ? 300 : layer ? 6 : undefined, minWidth: 90 }}>{layer ? null : <Button onClick={() => setOpen((o) => !o)}>Aviso</Button>}</View></Wrap>
      {themed ? <UiProvider theme={dark}>{note}</UiProvider> : note}
      {layer ? <View style={{ height: 240 }} /> : null}
      {Array.from({ length: post }, (_, i) => <Text key={`p${i}`}>{`Linha ${i}`}</Text>)}
      {toastIn && Container ? <Container /> : null}
    </Box>
  );
}
function Shell({ kind, beside, ...p }: any) {
  const T = beside && Container ? <Container /> : null;
  const [open, setOpen] = React.useState(true); const c = () => { L.push('close'); setOpen(false); };
  const b = <Body {...p} />; const foot = <Button>Salvar</Button>; const re = <Button onClick={() => setOpen(true)}>Reabrir</Button>;
  switch (kind) {
    case 'dialog': return <>{re}<Dialog open={open} title="Editar item" onClose={c} closeLabel="Fechar"><DialogContent>{b}</DialogContent>{T}<DialogActions>{foot}</DialogActions></Dialog></>;
    case 'drawerbottom': return <>{re}<Drawer open={open} anchor="bottom" onClose={c}><DrawerContent>{b}</DrawerContent>{T}</Drawer></>;
    case 'drawerright': return <>{re}<Drawer open={open} anchor="right" width={300} onClose={c}><DrawerContent>{b}</DrawerContent>{T}</Drawer></>;
    case 'sheet': return <>{re}<Sheet open={open} title="Editar item" closeLabel="Fechar" onOpenChange={(o) => { if (!o) c(); }} footer={foot}>{b}</Sheet></>;
    case 'sheetside': return <>{re}<Sheet open={open} position="right" title="Editar item" closeLabel="Fechar" onOpenChange={(o) => { if (!o) c(); }} footer={foot}>{b}</Sheet></>;
    case 'alert': return <>{re}<AlertDialog open={open} title="Editar item" cancelText="Cancelar" confirmText="Sim" closeLabel="Fechar" onClose={c}>{b}</AlertDialog></>;
    case 'usable': return <>{re}<UsableModal open={open} title="Editar item" onClose={c} closeLabel="Fechar" backLabel="Voltar" footer={foot}>{b}</UsableModal></>;
    case 'stacked': return <ModalStackProvider>{re}<StackedModal open={open} navigationTitle="Editar item" onClose={c} closeLabel="Fechar" backLabel="Voltar" actions={foot}>{b}</StackedModal></ModalStackProvider>;
    case 'screen': return <View style={{ height: 780 }}><ScrollView><Box p={3}>{b}</Box></ScrollView>{T}</View>;
    case 'popover': return <Popover open={open} aria-label="P" onClose={c} maxWidth={320}><Box p={2}>{b}</Box></Popover>;
    default: return <Box p={3}>{b}</Box>;
  }
}
export const Modals = {
  args: { kind: 'dialog', keepMounted: false, start: false, themed: false, nest: '', layer: '', tall: false, toastIn: false, beside: false, pre: 0, post: 40 },
  render: (a: any) => <ToastProvider><Shell {...a} />{Container && !a.toastIn && !a.beside ? <Container /> : null}</ToastProvider>,
};
