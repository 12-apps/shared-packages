import type { ReactNode } from 'react';

/**
 * THE CONTRACT BOTH `FactList` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */
export interface Fact {
  /** Stable across renders: React's key for the pair. */
  key: string;
  /** What the value is ("State", "Model"), drawn small and secondary. */
  label: string;
  /** The value: a string is drawn as body text, anything else as it is (a chip). */
  value: ReactNode;
  /** Test id of the value's cell. */
  dataTestId?: string;
}

export interface FactListBaseProps {
  facts: readonly Fact[];
  /**
   * Below this width of its own, in px, every value sits under its label;
   * from it up, the labels are one column as wide as the widest of them and
   * the values a second. Default {@link FACT_LIST_STACK_BELOW}.
   */
  stackBelow?: number;
  testID?: string;
  dataTestId?: string;
}

/** The default width, in px, below which the pairs stack. */
export const FACT_LIST_STACK_BELOW = 480;
