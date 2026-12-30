import { placeByWidth } from '@12-apps/ui/dialog-placement';
import { Dialog, DialogActions, DialogContent } from '@12-apps/ui/feedback/Dialog';
import { Button } from '@12-apps/ui/form/Button';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

/**
 * FUT-9457's `placement` from the native build of its own subpath, at
 * `?view=dialog-placement`; `dialog-placement.spec.ts` measures it.
 */
export function DialogPlacementSection(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  const close = (): void => setOpen(false);
  return (
    <>
      <Button testID="placement-open" onClick={() => setOpen(true)}>Open placed dialog</Button>
      <Dialog
        open={open}
        title="Lemonade"
        onClose={close}
        testID="placement-dialog"
        placement={placeByWidth({ topOffset: 40, endWidth: 420 })}
      >
        <DialogContent>
          <Text>Pressed to order, with mint.</Text>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Add</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
