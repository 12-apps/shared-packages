import { useState, type JSX } from 'react';

import type { ConfirmActionCopy } from '../../../copy';
import { useConfirmAction } from '../../feedback/ConfirmAction/ConfirmAction.hooks';
import type { UseConfirmActionResult } from '../../feedback/ConfirmAction/ConfirmAction.types';

/**
 * How the popup should read for the rows about to be acted on.
 *
 * Built from the SELECTION rather than from a single row, because the same
 * guard covers a bulk action: "Delete 4 categories?" and "Delete the category
 * Drinks?" are the same question asked of a different-sized selection — and an
 * operator who multi-selected by mistake is exactly who this popup is for.
 */
export interface RowConfirmCopy {
  title: string;
  description: string;
  /** Echoed into the popup; omit for a multi-row selection the title covers. */
  entityName?: string;
  /** The VERB. Required, never defaulted — see {@link useRowConfirm}. */
  confirmText: string;
  /** Override where the word "cancel" would mean the ACTION itself. */
  cancelText?: string;
  /** Require typing this before the confirm enables — for the unrecoverable few. */
  typeToConfirm?: string;
}

export interface RowConfirmOptions<T> {
  /**
   * The destructive write, over the whole selection. Called ONLY after the
   * operator confirms; throw (or reject) to keep the popup open carrying the
   * message.
   */
  write: (rows: T[]) => Promise<unknown>;
  /** The wording, given the selection. */
  describe: (rows: T[]) => RowConfirmCopy;
  dataTestId: string;
  /** Shown when `write` fails without a message of its own. */
  errorText: string;
  /** The dialog's own words. REQUIRED — this package ships no default copy. */
  copy: ConfirmActionCopy;
}

export interface RowConfirm<T> {
  /** Hand this a grid action's `rows`: it opens the popup and writes nothing. */
  request: (rows: T[]) => void;
  /** Render next to the grid. */
  dialog: JSX.Element | null;
}

/** What either renderer's `ConfirmActionDialog` is handed, while a selection is held. */
export interface RowConfirmDialog extends RowConfirmCopy {
  state: UseConfirmActionResult;
  copy: ConfirmActionCopy;
  dataTestId: string;
}

/**
 * The state behind {@link RowConfirm}, with no renderer: the selection held
 * while the popup is open, the write over exactly it, an empty selection that
 * opens nothing. `dialog` is null while nothing is held.
 */
export function useRowConfirmState<T>({
  write,
  describe,
  dataTestId,
  errorText,
  copy,
}: RowConfirmOptions<T>): { request: (rows: T[]) => void; dialog: RowConfirmDialog | null } {
  const [target, setTarget] = useState<T[] | null>(null);

  const state = useConfirmAction(async () => {
    if (!target) return;
    await write(target);
    setTarget(null);
  }, errorText);

  const request = (rows: T[]): void => {
    // An empty selection has nothing to confirm — asking would be a popup about
    // nothing, and confirming it would write nothing.
    if (rows.length === 0) return;
    setTarget(rows);
    state.request();
  };

  return {
    request,
    dialog: target ? { state, copy, ...describe(target), dataTestId } : null,
  };
}
