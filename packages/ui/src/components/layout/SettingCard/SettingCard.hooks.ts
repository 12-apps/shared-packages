import { useLayoutEffect, useRef, type RefObject } from 'react';

import { focusFirstTabbable } from '../../feedback/Dialog/Dialog.focus';

import { useSettingCardState } from './SettingCard.state';
import type { SettingCardProps } from './SettingCard.types';

export { saveErrorMessage, useAsyncSwitch, useSaveRunner } from './SettingCard.save';
export { useControllableOpen } from './SettingCard.state';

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
  const state = useSettingCardState(props);
  const bodyRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  useFocusHandoff(state.open, bodyRef, editRef);

  return { ...state, bodyRef, editRef };
}
