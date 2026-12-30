import { DIALOG_COLUMN, placeByWidth } from '@12-apps/ui/dialog-placement';
import { Dialog, DialogActions, DialogContent } from '@12-apps/ui/feedback/Dialog';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import { type ReactNode, useState } from 'react';

const placementFor = (query: URLSearchParams) =>
  placeByWidth(
    query.get('body') === 'columns'
      ? { columns: { media: 340, content: 420 }, footerHidden: query.get('fold') === '1' }
      : { topOffset: 40, endWidth: 420 },
  );

/** The two named columns and their own close button. */
function Columns({ lines, own, onClose }: { lines: ReactNode[]; own: boolean; onClose: () => void }) {
  return (
    <>
      <Box {...DIALOG_COLUMN.close}><Button onClick={onClose}>Close</Button></Box>
      <Box {...DIALOG_COLUMN.media} data-testid="placement-media">{lines.slice(0, 30)}</Box>
      <Box {...DIALOG_COLUMN.content} data-testid="placement-content" style={own ? { overflowY: 'auto' } : undefined}><Text component="h2" id="placement-title">Lemonade</Text>{lines.slice(30)}</Box>
    </>
  );
}

/**
 * FUT-9457's `placement` through the PUBLISHED web build, from its own subpath.
 * `ui-dialog-placement.spec.ts` measures where the paper lands at a phone, a
 * tablet and a desktop width, and that a long body can be scrolled to its end:
 * `?body=raw` passes lines with no `DialogContent`, `?body=column` a child that
 * scrolls itself, and `&title=no` drops the header. `?body=columns` (FUT-9458) asks
 * for two named columns and their own close button, and `&fold=1` folds the footer.
 */
export function UiDialogPlacementPage() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const query = new URLSearchParams(window.location.hash.split('?')[1]);
  const body = query.get('body');
  const columns = body === 'columns';
  const headed = !columns && query.get('title') !== 'no';
  const lines = Array.from({ length: body ? 60 : 1 }, (_, i) => <Text key={i}>{`Line ${i + 1}: pressed to order, with mint.`}</Text>);
  return (
    <Box p={2}>
      <Button dataTestId="placement-open" onClick={() => setOpen(true)}>Open placed dialog</Button>
      <Dialog
        open={open}
        title={headed ? 'Lemonade' : undefined}
        showCloseButton={headed}
        aria-labelledby={columns ? 'placement-title' : undefined}
        onClose={close}
        dataTestId="placement-dialog"
        placement={placementFor(query)}
      >
        {body === 'raw' && lines}
        {body === 'column' && <Box data-testid="placement-column" style={{ flex: '1 1 auto', overflowY: 'auto' }}>{lines}</Box>}
        {!body && <DialogContent>{lines}</DialogContent>}
        {columns && <Columns lines={lines} own={query.has('own')} onClose={close} />}
        <DialogActions>
          <Button onClick={close}>Add</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
