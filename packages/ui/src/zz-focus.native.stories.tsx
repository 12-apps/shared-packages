import * as React from 'react';
import { Text, View } from 'react-native';
import { MapPreview } from './components/data-display/MapPreview/index.native';
import { PickerSheet } from './components/form/PickerSheet/index.native';
import { Drawer, DrawerContent } from './components/layout/Drawer/index.native';
import { EN_US_MAP_PREVIEW_COPY } from './en-US.data-display';

export default { title: 'ZZ/Focus' };
const Rows = ({ n }: { n: number }) => (
  <>{Array.from({ length: n }, (_, i) => <Text key={i} style={{ height: 40 }}>{`Linha ${i + 1}`}</Text>)}</>
);
const Frame = ({ children }: { children: React.ReactNode }) => (
  <Drawer open onClose={() => undefined} anchor="right" dataTestId="d" aria-label="Pedido">
    <View style={{ height: 200, padding: 16 }}><Text>Cabecalho alto</Text></View>
    <DrawerContent><Rows n={20} />{children}<Rows n={20} /></DrawerContent>
  </Drawer>
);
const Picker = () => {
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => { (window as any).openPicker = () => setOpen(true); (window as any).closePicker = () => setOpen(false); }, []);
  return <PickerSheet open={open} onClose={() => setOpen(false)} title="Categoria" searchPlaceholder="Buscar" searchLabel="Buscar categoria" closeLabel="Fechar" items={Array.from({ length: 12 }, (_, i) => ({ id: `${i}`, label: `Categoria ${i}` }))} onPick={() => undefined} animated={false} />;
};
export const OverPicker = { render: () => <Frame><Picker /></Frame> };
export const OverMap = { render: () => <Frame><MapPreview copy={EN_US_MAP_PREVIEW_COPY} showSearch animated={false} height="300px" /></Frame> };
