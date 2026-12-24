import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { Pressable, Text as RNText, TextInput, View } from 'react-native';

import { AlertDialog } from '../components/data-display/AlertDialog/AlertDialog.native';
import { Sheet } from '../components/data-display/Sheet/Sheet.native';
import { Dialog } from '../components/feedback/Dialog/Dialog.native';
import { Drawer } from '../components/layout/Drawer/Drawer.native';
import { DropdownMenu } from '../components/navigation/DropdownMenu/index.native';

type Kind = 'dialog' | 'drawer' | 'sheet' | 'alert';
const Btn = React.forwardRef<View, { id: string; onPress?: () => void }>(({ id, onPress, ...o }, ref) => (
  <Pressable ref={ref} role="button" testID={id} onPress={onPress} {...o}><RNText>{id}</RNText></Pressable>
));
function Over({ kind, open, onClose, id, children }: { kind: Kind; open: boolean; onClose: () => void; id: string; children: React.ReactNode }) {
  const body = <View testID={`${id}-in`}>{children}</View>;
  if (kind === 'dialog') return <Dialog open={open} onClose={onClose} title="T" dataTestId={id}>{body}</Dialog>;
  if (kind === 'drawer') return <Drawer open={open} onClose={onClose} dataTestId={id}>{body}</Drawer>;
  if (kind === 'sheet') return <Sheet open={open} onOpenChange={onClose} title="T" dataTestId={id}>{body}</Sheet>;
  return <AlertDialog open={open} onClose={onClose} title="T" dataTestId={id}>{body}</AlertDialog>;
}
function Measure({ kind, scenario }: { kind: Kind; scenario: string }) {
  const [at, setAt] = React.useState(0);
  const other = React.useRef<View>(null);
  const cond = scenario.endsWith('cond');
  const base = scenario.replace('cond', '');
  const was = React.useRef(0);
  React.useEffect(() => {
    if (base === 'callereffect' && was.current && !at) (other.current as unknown as { focus(): void }).focus();
    was.current = at;
  }, [at, base]);
  const close = () => { setAt(0); if (base === 'callerpress') (other.current as unknown as { focus(): void }).focus(); };
  const show = (n: number, node: React.ReactElement) => (cond && at !== n ? null : node);
  return (
    <View>
      <Btn id="before" />
      <View ref={other} testID="other" tabIndex={0}><RNText>other</RNText></View>
      {base === 'menu' || base === 'menuauto' ? (
        <DropdownMenu trigger={<Btn id="opener" />} items={[{ id: 'a', label: 'A', dataTestId: 'item-a', onClick: () => undefined }, { id: 'b', label: 'B', dataTestId: 'item-b', onClick: () => setAt(1) }]} />
      ) : <Btn id="opener" onPress={() => setAt(1)} />}
      {show(1, <Over kind={kind} open={at === 1} onClose={close} id="one">
        {base === 'autofocus' || base === 'menuauto' ? <TextInput testID="field" autoFocus /> : null}
        <Btn id="next" onPress={() => setAt(2)} />
        <Btn id="done" onPress={close} />
      </Over>)}
      {show(2, <Over kind={kind} open={at === 2} onClose={close} id="two"><Btn id="done2" onPress={close} /></Over>)}
    </View>
  );
}
const meta: Meta<typeof Measure> = { title: 'ZZ/Measure', component: Measure, args: { kind: 'dialog', scenario: 'plain' }, argTypes: { kind: { control: 'text' }, scenario: { control: 'text' } } };
export default meta;
export const Case: StoryObj<typeof meta> = {};
