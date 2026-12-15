import type { VisuallyHiddenBaseProps } from './VisuallyHidden.base';

export type { VisuallyHiddenBaseProps } from './VisuallyHidden.base';

/** The web `VisuallyHidden`: the shared contract, plus an `id` a control can point `aria-describedby` at. */
export interface VisuallyHiddenProps extends VisuallyHiddenBaseProps {
  id?: string;
  'data-testid'?: string;
}
