import { ConfirmActionDialog } from '../../feedback/ConfirmAction/ConfirmAction.parts.native';

import { useRowConfirmState, type RowConfirm, type RowConfirmOptions } from './use-row-confirm.core';

export type { RowConfirm, RowConfirmCopy } from './use-row-confirm.core';

/**
 * A grid row action's confirmation on native: the same held selection as the
 * web (`./use-row-confirm.core`), drawn by the native `ConfirmActionDialog`.
 */
export function useRowConfirm<T>(options: RowConfirmOptions<T>): RowConfirm<T> {
  const { request, dialog } = useRowConfirmState(options);
  return { request, dialog: dialog ? <ConfirmActionDialog {...dialog} /> : null };
}
