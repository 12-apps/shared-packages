import { placeByWidth } from '@12-apps/ui/dialog-placement';
import { Dialog, DialogActions, DialogContent } from '@12-apps/ui/feedback/Dialog';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import { useState } from 'react';

/**
 * FUT-9457's `placement` through the PUBLISHED web build, from its own subpath.
 * `ui-dialog-placement.spec.ts` measures where the paper lands at a phone, a
 * tablet and a desktop width.
 */
export function UiDialogPlacementPage() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Box p={2}>
      <Button dataTestId="placement-open" onClick={() => setOpen(true)}>Open placed dialog</Button>
      <Dialog
        open={open}
        title="Lemonade"
        onClose={close}
        dataTestId="placement-dialog"
        placement={placeByWidth({ topOffset: 40, endWidth: 420 })}
      >
        <DialogContent>
          <Text>Pressed to order, with mint.</Text>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Add</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
