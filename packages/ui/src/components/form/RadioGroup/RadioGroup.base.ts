import type * as React from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH `RadioGroup` RENDERERS HONOUR — and nothing else.
 *
 * No MUI and no react-native here: this file ships in BOTH declaration
 * outputs. `value`, `onChange` and the group's own element props are each
 * renderer's (`RadioGroup.types.ts`, `RadioGroup.types.native.ts`).
 */
export type RadioGroupVariant = 'default' | 'cards' | 'buttons' | 'segments' | 'rows' | 'tiles';

export interface RadioOption {
  value: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  /**
   * The option's own test id: on the card (`cards` variant), in place of the index-based
   * `<dataTestId>-card-<n>`, and on the native `<input type="radio">` (`default` and `rows` variants).
   */
  dataTestId?: string;
}

export interface RadioGroupBaseProps {
  /**
   * The look. `rows` is a framed list: each option a bordered row with its
   * radio, its label in bold and its description at the row's right edge; the
   * chosen row takes the brand edge and a selected tint, and a disabled row's
   * description reads as a soft tag (why it cannot be picked). `tiles` is a
   * quieter list: each option a washed, rounded tile at least 48px tall, its
   * description tight under its label; a disabled tile fades whole. It has one
   * size, so `size` is not read, and in `neutral` the chosen radio is the body ink.
   */
  variant?: RadioGroupVariant;
  color?: ColorValue;
  size?: SizeValue;
  options: RadioOption[];
  label?: string;
  error?: boolean;
  helperText?: string;
  direction?: 'row' | 'column';
  /**
   * `default` and `cards`: lay the options in this many equal columns, row by
   * row (2 or 3 for a list of praças); `direction` is then not read. A group
   * with a label over 24 characters takes one column while the group is
   * narrower than 480px, so the long label never stacks a word per line, and
   * keeps its columns from there up (`RadioGroup.metrics.ts`). The count is the
   * caller's: a form that has more columns on a computer reads its own width
   * (`layout/WidthQuery`) and passes 2 or 3.
   */
  columns?: number;
  showDescriptions?: boolean;
  /**
   * `rows`: the group's width (px) from which a pickable row shows its
   * description; narrower, only a disabled row's stays, since it says why the
   * row cannot be picked. Unset, every description shows at every width.
   */
  descriptionsFrom?: number;
  /** Moves focus onto the chosen option when the group mounts (keyboard-first steps). */
  focusChosen?: boolean;
  /** `variant="cards"`: a visible radio in each card, before its label. */
  indicator?: boolean;
  dataTestId?: string;
}
