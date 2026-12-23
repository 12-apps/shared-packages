'use client';

import { ConfirmActionDialog } from '../../feedback/ConfirmAction';

import { useRemoveConfirmState, type RemoveConfirm, type RemoveConfirmOptions } from './use-remove-confirm.core';

export type { CardWriteResult } from './use-remove-confirm.core';

/**
 * The confirm-before-removing wiring every card/row menu repeats, in one place.
 *
 * It closes the three gaps a hand-rolled version keeps re-opening: the write
 * leaves ONLY on confirm; a refusal is surfaced twice — inside the popup, where
 * the operator is still deciding, and in the shared snackbar behind it — and a
 * failed attempt leaves the popup OPEN to be retried instead of vanishing over
 * a delete that never happened.
 *
 * The difference from {@link useRowConfirm} is which surface it serves: this one
 * is for a SELF-CONTAINED menu that already sits inside a
 * `CardActionsProvider`, so it reads the refresh and the error channel from
 * context and answers the `{ ok, error }` envelope those actions use.
 * `useRowConfirm` is for a grid whose actions are declared as `RowAction[]` and
 * act on a selection.
 *
 * ```tsx
 * const remove = useRemoveConfirm({
 *   write: () => deleteCategory({ tenantSlug, id: row.id }),
 *   title: copy.deleteTitle,
 *   entityName: row.name,
 *   description: copy.deleteDescription,
 *   confirmText: copy.delete,
 *   fallbackError: copy.deleteFailed,
 *   dataTestId: 'category-delete-confirm',
 * });
 * ```
 */
export function useRemoveConfirm(options: RemoveConfirmOptions): RemoveConfirm {
  const { request, dialog } = useRemoveConfirmState(options);
  return { request, dialog: <ConfirmActionDialog {...dialog} /> };
}
