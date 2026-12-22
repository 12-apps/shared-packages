import type { ReactNode } from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH `Label` RENDERERS HONOUR: no MUI and no react-native here,
 * because this file ships in both declaration outputs. See `Button.base.ts`.
 */
export type LabelVariant = 'default' | 'filled' | 'outlined' | 'glass' | 'gradient' | 'minimal';
export type LabelWeight = 'light' | 'regular' | 'medium' | 'semibold' | 'bold';

export interface LabelBaseProps {
  children?: ReactNode;
  /** The `id` of the field this label names; pressing the label focuses it. */
  htmlFor?: string;
  required?: boolean;
  disabled?: boolean;
  error?: boolean;
  variant?: LabelVariant;
  size?: SizeValue;
  color?: ColorValue;
  glow?: boolean;
  pulse?: boolean;
  loading?: boolean;
  helperText?: string;
  asteriskPlacement?: 'start' | 'end';
  icon?: ReactNode;
  iconPosition?: 'start' | 'end';
  /** Out of sight, still read aloud. */
  srOnly?: boolean;
  weight?: LabelWeight;
  transform?: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
  align?: 'left' | 'center' | 'right';
  nowrap?: boolean;
  truncate?: boolean;
  dataTestId?: string;
}
