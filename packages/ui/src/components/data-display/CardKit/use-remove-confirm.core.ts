import type { ConfirmActionCopy } from '../../../copy';
import type { JSX } from 'react';

import { useConfirmAction } from '../../feedback/ConfirmAction/ConfirmAction.hooks';
import type { ConfirmOptions, UseConfirmActionResult } from '../../feedback/ConfirmAction/ConfirmAction.types';

import { useCardActions } from './card-actions-context.core';

/** The `{ ok, error }` envelope a write action answers with. */
export interface CardWriteResult {
  ok: boolean;
  error?: string;
}

export interface RemoveConfirmOptions {
  /** The destructive write. Called ONLY after the operator confirms. */
  write: () => Promise<CardWriteResult>;
  /** The popup's question. */
  title: string;
  /** The row being removed, echoed into the popup so it names a thing. */
  entityName: string;
  /**
   * What happens, and whether it can be walked back. Say which — the difference
   * between a soft delete a recycle bin recovers and one nothing recovers is
   * the whole content of the decision being asked for.
   */
  description: string;
  /** The confirm button's VERB. Required, never defaulted. */
  confirmText: string;
  /** Used when the write fails without a message of its own. */
  fallbackError: string;
  /** The dialog's own words. REQUIRED — this package ships no default copy. */
  copy: ConfirmActionCopy;
  dataTestId: string;
}

export interface RemoveConfirm {
  /** Hand this to the menu item's `onClick`: it opens the popup, nothing more. */
  request: () => void;
  /** Render alongside the trigger. */
  dialog: JSX.Element;
}

/** What either renderer's `ConfirmActionDialog` is handed. */
export interface RemoveConfirmDialog extends ConfirmOptions {
  state: UseConfirmActionResult;
  copy: ConfirmActionCopy;
}

/**
 * The state behind {@link RemoveConfirm}, with no renderer: the write runs only
 * on confirm, a refusal goes to the shared channel AND keeps the popup open
 * carrying its message, a success re-reads the list. Each renderer's
 * `useRemoveConfirm` draws its own `ConfirmActionDialog` from `dialog`.
 */
export function useRemoveConfirmState({
  write,
  title,
  entityName,
  description,
  confirmText,
  fallbackError,
  dataTestId,
  copy,
}: RemoveConfirmOptions): { request: () => void; dialog: RemoveConfirmDialog } {
  const { onRefresh, notifyError } = useCardActions();

  const state = useConfirmAction(async () => {
    const result = await write();
    if (!result.ok) {
      const message = result.error ?? fallbackError;
      notifyError(message);
      // Rejecting is what keeps the popup open carrying `message`; the snackbar
      // above is what remains once the operator dismisses it.
      throw new Error(message);
    }
    onRefresh();
  }, fallbackError);

  return {
    request: state.request,
    dialog: { state, copy, title, entityName, description, confirmText, dataTestId },
  };
}
