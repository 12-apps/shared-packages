import { Popover } from '@12-apps/ui/data-display/Popover';
import { Dialog, DialogContent, DialogHeader } from '@12-apps/ui/feedback/Dialog';
import { Button } from '@12-apps/ui/form/Button';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';
import { Pressable } from 'react-native';

export const NOTICE = 'O estoque deste produto acabou enquanto o pedido era montado. Confira com a cozinha.';

/** The two kinds of `Popover` inside something else: a paper written in a card that takes a press, and a notice in a short dialog. */
export function PopoverInside(): React.JSX.Element {
  const [presses, setPresses] = React.useState(0);
  const [open, setOpen] = React.useState<'card' | 'dialog' | null>(null);
  const [anchor, setAnchor] = React.useState<React.ComponentRef<typeof Button> | null>(null);
  const opener = React.useRef<React.ComponentRef<typeof Button>>(null);
  const close = (): void => setOpen(null);
  return (
    <>
      <Stack direction="row" gap={1}>
        <Button ref={opener} variant="outline" onClick={() => setOpen('card')} testID="popover-card-open">
          Ver no pedido
        </Button>
        <Button variant="outline" onClick={() => setOpen('dialog')} testID="popover-dialog-open">
          Editar item
        </Button>
      </Stack>
      <Pressable onPress={() => setPresses((now) => now + 1)} testID="popover-card">
        <Text testID="popover-card-count">{`Pedido: ${presses}`}</Text>
        <Popover open={open === 'card'} anchorEl={opener.current} onClose={close} maxWidth={220} dataTestId="popover-in-card" aria-label="Pedido">
          <Text>{NOTICE}</Text>
        </Popover>
      </Pressable>
      <Dialog open={open === 'dialog'} size="xs" onClose={close} dataTestId="popover-dialog" aria-label="Editar item">
        <DialogHeader title="Editar item" />
        <DialogContent>
          <Button ref={setAnchor} testID="popover-dialog-add">
            Adicionar
          </Button>
          <Popover
            nonModal
            open={anchor !== null}
            anchorEl={anchor}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            maxWidth={220}
            dataTestId="popover-dialog-notice"
          >
            <Text>{NOTICE}</Text>
          </Popover>
        </DialogContent>
      </Dialog>
    </>
  );
}
