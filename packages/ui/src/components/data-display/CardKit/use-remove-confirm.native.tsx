import { ConfirmActionDialog } from '../../feedback/ConfirmAction/ConfirmAction.parts.native';

import { useRemoveConfirmState, type RemoveConfirm, type RemoveConfirmOptions } from './use-remove-confirm.core';

export type { CardWriteResult, RemoveConfirm, RemoveConfirmOptions } from './use-remove-confirm.core';

/**
 * The remove confirmation on native: the same state as the web
 * (`./use-remove-confirm.core`), drawn by the native `ConfirmActionDialog`.
 */
export function useRemoveConfirm(options: RemoveConfirmOptions): RemoveConfirm {
  const { request, dialog } = useRemoveConfirmState(options);
  return { request, dialog: <ConfirmActionDialog {...dialog} /> };
}
