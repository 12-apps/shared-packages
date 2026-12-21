import type { ReactNode } from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR — and nothing else.
 *
 * No MUI and no react-native here: this file is in BOTH declaration outputs,
 * and a native consumer has no `@mui/material` to resolve a type import
 * against. See `Button.base.ts`.
 */
export type SliderVariant = 'default' | 'range' | 'marks' | 'gradient';

/** One value, or one per thumb. */
export type SliderValue = number | number[];

export interface SliderMark {
  value: number;
  label?: string;
}

/** The props this component adds to MUI's; the web interface extends this one too. */
export interface SliderOwnProps {
  /**
   * The variant of the slider
   */
  variant?: SliderVariant;

  /**
   * The color theme of the slider
   */
  color?: ColorValue;

  /**
   * The size of the slider
   */
  size?: SizeValue;

  /**
   * Label for the slider
   */
  label?: string;

  /**
   * Whether to show the current value
   */
  showValue?: boolean;

  /**
   * Whether the slider should have a glow effect
   */
  glow?: boolean;

  /**
   * Whether the slider should have glass morphism effect
   */
  glass?: boolean;

  /**
   * Whether the slider should have gradient effects
   */
  gradient?: boolean;

  /**
   * Custom thumb icon
   */
  thumbIcon?: ReactNode;

  /**
   * Whether to show marks
   */
  showMarks?: boolean;

  /**
   * Custom marks array
   */
  customMarks?: Array<SliderMark>;

  /**
   * Unit to display with the value
   */
  unit?: string;

  /**
   * Format function for the value display
   */
  formatValue?: (value: number) => string;

  /**
   * Whether the slider is in loading state
   */
  loading?: boolean;

  /**
   * Whether to show ripple effect
   */
  ripple?: boolean;

  /**
   * Whether the slider should have pulse animation
   */
  pulse?: boolean;

  /**
   * Test identifier for testing purposes
   * When provided, generates testIds for all slider elements:
   * - `${dataTestId}` - Root container
   * - `${dataTestId}-slider` - Slider component
   * - `${dataTestId}-track` - Slider track
   * - `${dataTestId}-thumb` - Slider thumb
   * - `${dataTestId}-value-label` - Value label (if showValue is enabled)
   * - `${dataTestId}-label` - Label text (if label is provided)
   */
  dataTestId?: string;
}

/**
 * The own props, plus the ones the web takes from MUI's `SliderProps` that mean
 * the same thing on a device. They are written out because MUI's type cannot be
 * imported here; the web interface keeps reading them from MUI.
 *
 * `onChange`, `onChangeCommitted`, `onClick`, `onFocus` and `onBlur` are NOT
 * here: their event is a DOM one on the web and a react-native one on a device.
 */
export interface SliderBaseProps extends SliderOwnProps {
  value?: number | readonly number[];
  defaultValue?: number | readonly number[];
  min?: number;
  max?: number;
  /** `null` restricts the value to the marks. */
  step?: number | null;
  /** The step of Page Up, Page Down and Shift + arrow. */
  shiftStep?: number;
  /** `true` draws one mark per step. */
  marks?: boolean | ReadonlyArray<{ value: number; label?: ReactNode }>;
  disabled?: boolean;
  /** Whether a thumb stops at its neighbour instead of passing it. */
  disableSwap?: boolean;
  /** Reported on the change event's target. */
  name?: string;
  track?: 'normal' | 'inverted' | false;
  orientation?: 'horizontal' | 'vertical';
  /** Maps the slider's position to the value shown and announced. */
  scale?: (value: number) => number;
  valueLabelDisplay?: 'on' | 'auto' | 'off';
  valueLabelFormat?: string | ((value: number, index: number) => ReactNode);
  getAriaLabel?: (index: number) => string;
  getAriaValueText?: (value: number, index: number) => string;
}
