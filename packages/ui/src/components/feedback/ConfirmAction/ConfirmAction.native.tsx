import * as React from 'react';

import { useConfirmAction } from './ConfirmAction.hooks';
import { ConfirmActionDialog } from './ConfirmAction.parts.native';
import type { ConfirmActionProps } from './ConfirmAction.types';
import type { InlineLevel } from '../../../platform/inline-level';

/**
 * The native `ConfirmAction`: the web's render-prop guard over the native
 * dialog. The guarded handler runs only after the operator confirms.
 */
export function ConfirmAction({ onConfirm, children, ...options }: ConfirmActionProps): React.ReactElement {
  const state = useConfirmAction(onConfirm, options.errorText);
  return (
    <>
      {children(state.request, { pending: state.pending })}
      <ConfirmActionDialog state={state} {...options} />
    </>
  );
}

ConfirmAction.displayName = 'ConfirmAction';
// Laid out as its trigger is; the dialog draws nothing in place.
(ConfirmAction as InlineLevel).inlineLevel = ({ children }) => ({
  holds: (children as ConfirmActionProps['children'])(() => undefined, { pending: false }),
});
