import { Dialog, DialogActions, DialogContent, DialogHeader } from '@12-apps/ui/feedback/Dialog';
import { InlineConfirm } from '@12-apps/ui/feedback/InlineConfirm';
import { Button } from '@12-apps/ui/form/Button';
import { Drawer, DrawerContent } from '@12-apps/ui/layout/Drawer';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';
import { Pressable, TextInput } from 'react-native';

import { Section } from './Section';

/** A dialog with a confirmation inside it, and a sheet, short enough not to scroll, whose first control is a text field. */
export function OverlayFocusSection(): React.JSX.Element {
  const [open, setOpen] = React.useState<'dialog' | 'sheet' | null>(null);
  const [confirming, setConfirming] = React.useState(false);
  const remove = React.useRef<React.ComponentRef<typeof Button>>(null);
  const [presses, setPresses] = React.useState(0);
  const [parent, setParent] = React.useState(0);
  const close = (): void => {
    setConfirming(false);
    setOpen(null);
  };
  return (
    <Section title="Foco" testID="section-focus">
      {/* What a press outside an overlay lands over. */}
      <Button onClick={() => setPresses((count) => count + 1)} testID="focus-under">
        {`Embaixo: ${presses}`}
      </Button>
      <Button onClick={() => setOpen('dialog')} testID="focus-dialog-open">
        Abrir diálogo
      </Button>
      <Button onClick={() => setOpen('sheet')} testID="focus-sheet-open">
        Abrir busca
      </Button>
      {/* A card that keeps its overlays mounted: a press outside them is not a press of the card. */}
      <Pressable onPress={() => setParent((count) => count + 1)} testID="focus-parent">
        <Text testID="focus-parent-count">{`Cartão: ${parent}`}</Text>
        <Dialog open={open === 'dialog'} size="xs" onClose={close} dataTestId="focus-dialog">
          <DialogHeader title="Aparelho" showCloseButton onClose={close} dataTestId="focus-dialog" />
          <DialogContent>
            <InlineConfirm
              open={confirming}
              confirmText="Remover"
              cancelText="Manter"
              onConfirm={() => Promise.resolve()}
              onCancel={() => setConfirming(false)}
              returnFocusTo={() => remove.current}
              title="Remover o aparelho?"
              dataTestId="focus-confirm"
            />
          </DialogContent>
          <DialogActions>
            <Button ref={remove} size="sm" onClick={() => setConfirming(true)} testID="focus-dialog-remove">
              Remover aparelho
            </Button>
            <Button size="sm" onClick={close} testID="focus-dialog-done">
              Pronto
            </Button>
          </DialogActions>
        </Dialog>
        <Drawer open={open === 'sheet'} onClose={close} anchor="bottom" height="auto" paperStyle={{ maxHeight: 500 }} dataTestId="focus-sheet" aria-label="Busca">
          <DrawerContent dataTestId="focus-sheet-content">
            {Array.from({ length: 6 }, (_, index) => (
              <Text key={index}>{`${index + 1}. Mesa livre.`}</Text>
            ))}
            <TextInput testID="focus-sheet-field" accessibilityLabel="Buscar" style={{ height: 40, borderWidth: 1 }} />
            {Array.from({ length: 6 }, (_, index) => (
              <Text key={index}>{`${index + 7}. Mesa livre.`}</Text>
            ))}
          </DrawerContent>
          <Stack p={2}>
            <Button onClick={close} testID="focus-sheet-done">
              Pronto
            </Button>
          </Stack>
        </Drawer>
      </Pressable>
    </Section>
  );
}
