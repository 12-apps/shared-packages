import { useCallback, useEffect, useRef, useState } from 'react';

import type { SettingCardBaseProps } from './SettingCard.base';
import { useSaveRunner } from './SettingCard.save';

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
 * What an editable card does whichever renderer draws it: its open state, the
 * save and its outcome, and Cancel. Where focus goes is each renderer's own.
 */
export function useSettingCardState(props: SettingCardBaseProps) {
  const { copy, onSave, onCancel, open: openProp, defaultOpen = false, onOpenChange, formatError } = props;
  const disabled = props.disabled ?? false;
  const saveDisabled = props.saveDisabled ?? false;
  const [open, setOpen] = useControllableOpen(openProp, defaultOpen, onOpenChange);
  const { saving, error, run, reset, dismissError } = useSaveRunner(formatError, copy.saveFailed);

  // However the card closed — Cancel, a save, or a controlling host — the
  // next opening starts without the last one's error.
  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  // The host says the refused value is gone (put back): the line describing
  // that refusal goes with it. Only a change counts: never the mount, nor an
  // <Activity> reveal, which re-runs the effect with the line still kept.
  const { saveErrorClearKey } = props;
  const clearKey = useRef(saveErrorClearKey);
  useEffect(() => {
    if (clearKey.current === saveErrorClearKey) return;
    clearKey.current = saveErrorClearKey;
    dismissError();
  }, [saveErrorClearKey, dismissError]);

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

  return { open, disabled, saveDisabled, saving, error, openCard, cancel, save };
}
