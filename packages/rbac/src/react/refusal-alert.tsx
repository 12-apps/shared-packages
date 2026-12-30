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

/** How the reader last moved the focus while a save runs: a Tab, a press, or an arrival from a control in use. */
type ReaderMove = PointerEvent | KeyboardEvent | FocusEvent;

/**
 * Whether a focus left a control still in use. A dialog moves the focus by
 * itself only once it was lost: from nowhere, from its frame around the button,
 * or from a control the save disabled. Any other move is the reader's, with
 * assistive technology too, which may send no key and no press.
 */
function leftAControl(origin: EventTarget | null, button: unknown): boolean {
  if (!(origin instanceof Element) || !(button instanceof Element)) return false;
  return !origin.contains(button) && !origin.matches(':disabled, [aria-disabled="true"]');
}

/** Tells every move of the reader until the returned function is called. A device has no document. */
function watchReader(button: RefObject<unknown>, moved: (move: ReaderMove) => void): (() => void) | undefined {
  if (typeof document === 'undefined') return undefined;
  const onFocus = (event: FocusEvent): void => {
    if (leftAControl(event.relatedTarget, button.current)) moved(event);
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Tab') moved(event);
  };
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', moved, true);
  document.addEventListener('focusin', onFocus, true);
  return () => {
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('pointerdown', moved, true);
    document.removeEventListener('focusin', onFocus, true);
  };
}

/** Whether the reader's last move is what brought the focus to `holder`. */
function wentTo(holder: Element, move: ReaderMove | null): boolean {
  if (!move) return false;
  return 'key' in move || (move.target instanceof Node && holder.contains(move.target));
}

/**
 * Whether the focus is where the button's own disabling left it. That is what
 * the button sits in (the body, the dialog's frame), the button itself, or the
 * dialog's first button, where a dialog puts a focus it lost by itself. The
 * reader can go to that first button too, so there their own move decides; any
 * other place is theirs. A device has no document to ask, and its button takes
 * no focus from a field.
 */
function focusWasDropped(button: unknown, move: ReaderMove | null): boolean {
  if (typeof document === 'undefined') return true;
  const holder = document.activeElement;
  if (!holder) return true;
  if (!(button instanceof Element)) return false;
  if (holder.contains(button)) return true;
  const first = button.closest('[role="dialog"]')?.querySelector('button');
  return holder === first && !wentTo(holder, move);
}

/**
 * The save button, focused again when the save it sent is refused and the focus
 * was dropped meanwhile. It is disabled while the save runs, and that can drop
 * the focus, so a keyboard would start over from the top of the dialog. The
 * dialog stays usable during the save: a reader who moved on is left there.
 */
export function useFocusAfterRefusal(
  busy: boolean,
  refused: boolean,
): { button: RefObject<ComponentRef<typeof Button> | null>; sent: () => void } {
  const button = useRef<ComponentRef<typeof Button>>(null);
  const waiting = useRef(false);
  const lastMove = useRef<ReaderMove | null>(null);
  useEffect(() => {
    if (!busy) return undefined;
    return watchReader(button, (move) => {
      lastMove.current = move;
    });
  }, [busy]);
  useEffect(() => {
    if (busy || !waiting.current) return;
    waiting.current = false;
    if (refused && focusWasDropped(button.current, lastMove.current)) button.current?.focus();
  }, [busy, refused]);
  return {
    button,
    sent: () => {
      waiting.current = true;
      lastMove.current = null;
    },
  };
}
