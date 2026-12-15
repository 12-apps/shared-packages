import type { VisuallyHiddenBaseProps } from './VisuallyHidden.base';

export type { VisuallyHiddenBaseProps } from './VisuallyHidden.base';

/** The native `VisuallyHidden`: the shared contract and the native `nativeID` a label can point at. */
export interface VisuallyHiddenProps extends VisuallyHiddenBaseProps {
  nativeID?: string;
  'data-testid'?: string;
}
