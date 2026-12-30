import { placeByWidth } from '@12-apps/ui/dialog-placement';
import { Dialog, DialogActions, DialogContent } from '@12-apps/ui/feedback/Dialog';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import { useState } from 'react';

/**
 * FUT-9457's `placement` through the PUBLISHED web build, from its own subpath.
 * `ui-dialog-placement.spec.ts` measures where the paper lands at a phone, a
 * tablet and a desktop width, and that a long body can be scrolled to its end:
 * `?body=raw` passes lines with no `DialogContent`, `?body=column` a child that
 * scrolls itself, and `&title=no` drops the header.
 */
export function UiDialogPlacementPage() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const query = new URLSearchParams(window.location.hash.split('?')[1]);
  const body = query.get('body');
  const lines = Array.from({ length: body ? 60 : 1 }, (_, i) => <Text key={i}>{`Line ${i + 1}: pressed to order, with mint.`}</Text>);
  return (
    <Box p={2}>
      <Button dataTestId="placement-open" onClick={() => setOpen(true)}>Open placed dialog</Button>
      <Dialog
        open={open}
        title={query.get('title') === 'no' ? undefined : 'Lemonade'}
        showCloseButton={query.get('title') !== 'no'}
        onClose={close}
        dataTestId="placement-dialog"
        placement={placeByWidth({ topOffset: 40, endWidth: 420 })}
      >
        {body === 'raw' && lines}
        {body === 'column' && <Box data-testid="placement-column" style={{ flex: '1 1 auto', overflowY: 'auto' }}>{lines}</Box>}
        {!body && <DialogContent>{lines}</DialogContent>}
        <DialogActions>
          <Button onClick={close}>Add</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
