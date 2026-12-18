import type { InlineConfirmBaseProps } from './InlineConfirm.base';

export type { InlineConfirmBaseProps } from './InlineConfirm.base';

/** The web `InlineConfirm`: the shared contract, with a DOM element to hand focus back to. */
export interface InlineConfirmProps extends InlineConfirmBaseProps {
  /**
   * Where focus goes back after a cancel, read on the commit that closes the
   * confirmation. REQUIRED in practice when the host hides its trigger while
   * the confirmation is open: the trigger is unmounted then, and only this can
   * reach the one rendered again.
   */
  returnFocusTo?: () => HTMLElement | null;
}
