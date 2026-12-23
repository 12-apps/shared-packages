import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

import { focusFirstTabbable } from '../../feedback/Dialog/Dialog.focus';

import { useSaveRunner } from './SettingCard.save';
import type { SettingCardProps } from './SettingCard.types';

export { saveErrorMessage, useAsyncSwitch, useSaveRunner } from './SettingCard.save';

/**
 * Open state that is controlled when `open` is passed and uncontrolled
 * otherwise — the shape MUI's own `useControlled` has, without its dev-only
 * warnings reaching into this package's surface.
 */
export function useControllableOpen(
  open: boolean | undefined,
  defaultOpen: boolean,
  onOpenChange: ((open: boolean) => void) | undefined,
): [boolean, (next: boolean) => void] {
  const [inner, setInner] = useState(defaultOpen);
  const controlled = open !== undefined;
  const value = controlled ? open : inner;

  const setOpen = useCallback(
    (next: boolean) => {
      if (!controlled) setInner(next);
      onOpenChange?.(next);
    },
    [controlled, onOpenChange],
  );

  return [value, setOpen];
}

/**
 * Focus follows the card: into it when it opens, back to the trigger when it
 * closes.
 *
 * Inward, it is the Dialog's own rule (`focusFirstTabbable`, FUT-2696): the
 * first tabbable descendant, and a caller's `autoFocus` keeps winning. The
 * card is NOT a trap — it is inline, the rest of the page is still there, and
 * locking Tab inside it would strand a keyboard user who wants to leave
 * mid-edit. What it owes them is the round trip: the Edit trigger unmounts
 * while the card is open, so without the return focus would fall to <body>
 * and the reader would start again from the top of the page.
 *
 * Only a TRANSITION moves focus: a card mounted open (or closed) leaves focus
 * where the page put it.
 */
export function useFocusHandoff(
  open: boolean,
  body: RefObject<HTMLElement | null>,
  trigger: RefObject<HTMLElement | null>,
): void {
  const previous = useRef(open);

  useLayoutEffect(() => {
    if (previous.current === open) return;
    previous.current = open;
    if (open && body.current) focusFirstTabbable(body.current);
    if (!open) trigger.current?.focus();
  }, [open, body, trigger]);
}

/**
 * Everything an editable card DOES, apart from how it looks: its open state,
 * the save and its outcome, Cancel, and where focus goes.
 */
export function useSettingCard(props: SettingCardProps) {
  const { copy, onSave, onCancel, open: openProp, defaultOpen = false, onOpenChange, formatError } = props;
  const disabled = props.disabled ?? false;
  const saveDisabled = props.saveDisabled ?? false;
  const [open, setOpen] = useControllableOpen(openProp, defaultOpen, onOpenChange);
  const { saving, error, run, reset } = useSaveRunner(formatError, copy.saveFailed);
  const bodyRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  useFocusHandoff(open, bodyRef, editRef);

  // However the card closed — Cancel, a save, or a controlling host — the
  // next opening starts without the last one's error.
  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  const openCard = useCallback(() => setOpen(true), [setOpen]);

  const cancel = useCallback(() => {
    if (saving) return;
    setOpen(false);
    onCancel?.();
  }, [saving, setOpen, onCancel]);

  const save = useCallback(() => {
    if (saving || saveDisabled) return;
    void run(onSave).then((saved) => {
      if (saved) setOpen(false);
    });
  }, [saving, saveDisabled, run, onSave, setOpen]);

  return { open, disabled, saveDisabled, saving, error, bodyRef, editRef, openCard, cancel, save };
}
