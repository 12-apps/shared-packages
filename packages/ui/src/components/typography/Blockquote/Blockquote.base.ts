import type React from 'react';

import type { ColorValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH `Blockquote` RENDERERS HONOUR — and nothing else.
 *
 * No MUI and no react-native here: this file ships in both declaration
 * outputs. The web adds a `<blockquote>`'s attributes in
 * `Blockquote.types.ts`; the native side adds a react-native `View`'s props in
 * `Blockquote.types.native.ts`.
 */
export type BlockquoteVariant = 'default' | 'bordered' | 'citation';

export interface BlockquoteBaseProps {
  /** `default` draws a left rule, `bordered` a gradient ring, `citation` a centred card. */
  variant?: BlockquoteVariant;
  /** Shown under the quote, after an em dash. */
  author?: string;
  /** Shown under the author, smaller and fainter. */
  source?: string;
  /** The rule, ring and quote mark's hue; `citation` ignores it but for the mark. */
  color?: ColorValue;
  children: React.ReactNode;
  testID?: string;
  dataTestId?: string;
}
