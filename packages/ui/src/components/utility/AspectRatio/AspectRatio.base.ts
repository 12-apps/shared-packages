import type { ReactNode } from 'react';

/**
 * THE `AspectRatio` CONTRACT BOTH RENDERERS HONOUR: the ratios, what `custom`
 * means and how a cap is read. No MUI and no react-native here: this file ships
 * in both declaration outputs.
 */
export type AspectRatioVariant = '16:9' | '4:3' | '1:1' | '3:2' | '21:9' | 'custom';

export interface AspectRatioBaseProps {
  children: ReactNode;
  variant?: AspectRatioVariant;
  ratio?: number; // For custom ratios (width / height)
  maxWidth?: number | string;
  maxHeight?: number | string;
  dataTestId?: string;
}

const RATIOS: Record<Exclude<AspectRatioVariant, 'custom'>, number> = {
  '16:9': 16 / 9,
  '4:3': 4 / 3,
  '1:1': 1,
  '3:2': 3 / 2,
  '21:9': 21 / 9,
};

/** Width over height. `custom` with no `ratio` is 16:9. */
export function resolveRatio(variant: AspectRatioVariant, ratio: number | undefined): number {
  if (variant === 'custom') return ratio || RATIOS['16:9'];
  return RATIOS[variant] ?? RATIOS['16:9'];
}

/** A numeric cap of `1` or less (and not `0`) is a fraction of the parent; above it, design px. */
export const isFractionCap = (value: number): boolean => value <= 1 && value !== 0;
