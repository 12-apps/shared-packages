import { Popover } from '@12-apps/ui/data-display/Popover';
import { Dialog, DialogActions, DialogContent, DialogHeader } from '@12-apps/ui/feedback/Dialog';
import { InlineConfirm } from '@12-apps/ui/feedback/InlineConfirm';
import { Button } from '@12-apps/ui/form/Button';
import { Drawer, DrawerContent } from '@12-apps/ui/layout/Drawer';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import { DropdownMenu } from '@12-apps/ui/navigation/DropdownMenu';
import * as React from 'react';
import { Pressable, TextInput, type View } from 'react-native';

import { Section } from './Section';

/** What a drawer's own buttons open over it, each beside the button that opened it. */
function SheetLayers(): React.JSX.Element {
  const [anchor, setAnchor] = React.useState<View | null>(null);
  const opener = React.useRef<View>(null);
  return (
    <>
      <Button ref={opener} variant="outline" onClick={() => setAnchor(opener.current)} testID="focus-note-open">
        Aviso
      </Button>
      <Popover open={anchor !== null} anchorEl={anchor} onClose={() => setAnchor(null)} dataTestId="focus-note" aria-label="Aviso">
        <Button size="sm" onClick={() => setAnchor(null)} testID="focus-note-done">
          Entendi
        </Button>
      </Popover>
      <DropdownMenu
        trigger={
          <Button variant="outline" testID="focus-menu-open">
            Mais
          </Button>
        }
        items={[{ id: 'split', label: 'Dividir a conta', dataTestId: 'focus-menu-item' }]}
        dataTestId="focus-menu"
      />
    </>
  );
}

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
          <Stack p={2} gap={1} direction="row">
            <Button onClick={close} testID="focus-sheet-done">
              Pronto
            </Button>
            <SheetLayers />
          </Stack>
        </Drawer>
      </Pressable>
    </Section>
  );
}
