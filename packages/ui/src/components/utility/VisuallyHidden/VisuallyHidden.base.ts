import type { ReactNode } from 'react';

/**
 * THE CONTRACT BOTH `VisuallyHidden` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */
export interface VisuallyHiddenBaseProps {
  /** What a screen reader hears. Plain text: on native it is a `Text`. */
  children: ReactNode;
  testID?: string;
  dataTestId?: string;
}
