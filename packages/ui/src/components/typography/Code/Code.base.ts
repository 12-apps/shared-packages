import type React from 'react';

import type { SizeValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH `Code` RENDERERS HONOUR — and nothing else.
 *
 * No MUI and no react-native here: this file ships in both declaration
 * outputs. The web adds an element's attributes in `Code.types.ts`; the native
 * side adds a react-native `View`'s props in `Code.types.native.ts`.
 */
export type CodeVariant = 'inline' | 'block' | 'highlight';

export interface CodeBaseProps {
  /** `inline` sits in a line of text; `block` and `highlight` take their own, and scroll sideways. */
  variant?: CodeVariant;
  /** A badge in the top-left corner of a block. */
  language?: string;
  /** A copy button in the top-right corner of a block; copies `children` when it is a string. */
  copyable?: boolean;
  /** The copy button's tooltip and name; defaults to `UI_LABELS['en-US'].code.copy`. */
  copyLabel?: string;
  /** The same button right after a copy; defaults to `UI_LABELS['en-US'].code.copied`. */
  copiedLabel?: string;
  /** Numbers each line of a block whose `children` is a string. */
  lineNumbers?: boolean;
  size?: SizeValue;
  children: React.ReactNode;
  testID?: string;
  dataTestId?: string;
}
