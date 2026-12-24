import * as React from 'react';

import { CLOSE_DELAY_MS } from './Alert.metrics';

/** The dismissal: the alert collapses at once, and its host hears of it when the collapse is over. */
export function useDismiss(onClose: (() => void) | undefined): { shown: boolean; handleClose: () => void } {
  const [open, setOpen] = React.useState(true);
  const [isClosing, setIsClosing] = React.useState(false);

  const handleClose = () => {
    setIsClosing(true);
    window.setTimeout(() => {
      setOpen(false);
      onClose?.();
    }, CLOSE_DELAY_MS);
  };

  return { shown: open && !isClosing, handleClose };
}
