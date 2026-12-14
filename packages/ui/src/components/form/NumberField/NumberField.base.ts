import type { ReactNode } from 'react';

import type { InputBaseProps } from '../Input/Input.base';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR — no MUI and no react-native here, so it
 * ships in both declaration outputs (see `Input.base.ts`).
 *
 * The value and its change are numbers, not strings, and the field's type,
 * keyboard and trailing slot are its own.
 */
export interface NumberFieldOwnProps {
  /** The value. `null` is an empty field — never `0`, never `NaN`. */
  value: number | null;
  /** Every edit, as the number it now reads, or `null` once cleared. */
  onChange: (value: number | null) => void;
  /**
   * The lowest value ArrowDown reaches, and what a blur raises a smaller one
   * to. Digits only, so the field never holds a negative number whatever this
   * says.
   */
  min?: number;
  /** The highest value ArrowUp reaches, and what a blur lowers a larger one to. */
  max?: number;
  /** How far one ArrowUp / ArrowDown moves the value. Defaults to 1. */
  step?: number;
  /**
   * The unit, drawn INSIDE the field's border at its end — "min", "%", "kg".
   * Also read to screen readers as part of the field's description.
   */
  suffix?: ReactNode;
  /**
   * What the digits mean, past the field's name ("4 a 6 dígitos"): the web's
   * `title` on the `<input>` (shown on hover), native's accessibility hint.
   */
  hint?: string;
  /**
   * The digits take no side padding of their own: the adornments already
   * space them from the border. For a narrow cell that must hold every digit.
   */
  flush?: boolean;
}

/** What `NumberField` takes over from the field contract. */
export type NumberFieldOwnedBaseKeys = 'type' | 'endAdornment' | 'maxLength';

export type NumberFieldBaseProps = Omit<InputBaseProps, NumberFieldOwnedBaseKeys> & NumberFieldOwnProps;
