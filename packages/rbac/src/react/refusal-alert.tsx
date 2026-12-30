'use client';

import { useEffect, useRef, useState, type ComponentRef, type JSX, type RefObject } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import type { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';

import type { RefusalAction } from './team-screen-parts';
import type { RbacRefusal } from './transport';

/**
 * Why a dialog's write was refused, at the top of that dialog (FUT-3137,
 * FUT-2434). The submit sits under the role list, so the content is usually
 * scrolled to the bottom when the answer lands; the alert brings itself into
 * view, or it would be as unseen as the page banner behind the modal it
 * replaces.
 */
export function RefusalAlert({
  title,
  refusal,
  action,
  testId,
}: {
  /** Absent when the sentence says it all. */
  title?: string | undefined;
  refusal: RbacRefusal;
  action?: RefusalAction;
  testId: string;
}): JSX.Element {
  // Every refusal is a new object, so a second identical one counts, and shows itself, again.
  const [shown, setShown] = useState({ refusal, attempt: 1 });
  if (shown.refusal !== refusal) setShown({ refusal, attempt: shown.attempt + 1 });
  const way = action?.(refusal);
  return (
    // The margin keeps the alert's edge off the scroller's when it scrolls up.
    <Box mb={2} scrollMarginTop={2} revealKey={shown.attempt}>
      <Alert variant="danger" title={title} description={refusal.error} data-testid={testId}>
        {way ? <Box mt={1}>{way}</Box> : null}
      </Alert>
    </Box>
  );
}

/**
 * Whether nobody holds the focus any more: nothing on the page, or only what
 * the button sits in (the body, the dialog that caught the lost focus) or the
 * button itself. A reader who moved on to another field holds it. A device has
 * no document to ask, and its button takes no focus from a field.
 */
function focusWasDropped(button: unknown): boolean {
  if (typeof document === 'undefined') return true;
  const holder = document.activeElement;
  return !holder || (button instanceof Node && holder.contains(button));
}

/**
 * The save button, focused again when the save it sent is refused and the focus
 * was dropped meanwhile. It is disabled while the save runs, and that can drop
 * the focus, so a keyboard would start over from the top of the dialog. The
 * fields stay usable during the save: a reader who went to one is left there.
 */
export function useFocusAfterRefusal(
  busy: boolean,
  refused: boolean,
): { button: RefObject<ComponentRef<typeof Button> | null>; sent: () => void } {
  const button = useRef<ComponentRef<typeof Button>>(null);
  const waiting = useRef(false);
  useEffect(() => {
    if (busy || !waiting.current) return;
    waiting.current = false;
    if (refused && focusWasDropped(button.current)) button.current?.focus();
  }, [busy, refused]);
  return {
    button,
    sent: () => {
      waiting.current = true;
    },
  };
}
