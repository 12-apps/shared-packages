'use client';

import { ConfirmActionDialog } from '../../feedback/ConfirmAction';

import { useRowConfirmState, type RowConfirm, type RowConfirmOptions } from './use-row-confirm.core';

export type { RowConfirm, RowConfirmCopy } from './use-row-confirm.core';

/**
 * Confirmation for a grid's `RowAction` — the per-row kebab entry and the
 * multi-select actions menu both, since they run the same handler.
 *
 * The SELECTION is held while the popup is open, so the write sees exactly the
 * rows the operator was looking at when they were asked. Re-reading the grid's
 * live selection at confirm time is the bug this shape avoids: the list can
 * refresh underneath an open dialog.
 *
 * `confirmText` is required and comes from `describe`, with no default. A verb
 * defaulted in the origin's language reads as finished to the next adopter
 * right up until an operator sees it — and `ConfirmOptions` already refuses to
 * default one for the same reason.
 */
export function useRowConfirm<T>(options: RowConfirmOptions<T>): RowConfirm<T> {
  const { request, dialog } = useRowConfirmState(options);
  return { request, dialog: dialog ? <ConfirmActionDialog {...dialog} /> : null };
}
