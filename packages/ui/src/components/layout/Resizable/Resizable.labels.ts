/**
 * The names a screen reader reads on the handles, in both languages. They live
 * with the component, not in `UiLabels`, so they load only with it.
 */
import type { ResizeHandle } from './Resizable.base';
import { EN_US_RESIZABLE_LABELS } from './Resizable.en-US';
import { PT_BR_RESIZABLE_LABELS } from './Resizable.pt-BR';

/** One name for each place a handle can be. */
export type ResizableLabels = Record<ResizeHandle, string>;

/** Both languages by tag: `labels={RESIZABLE_LABELS['pt-BR']}`. */
export const RESIZABLE_LABELS: { readonly 'pt-BR': ResizableLabels; readonly 'en-US': ResizableLabels } = {
  'pt-BR': PT_BR_RESIZABLE_LABELS,
  'en-US': EN_US_RESIZABLE_LABELS,
};
