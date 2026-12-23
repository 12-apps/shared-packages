import type { SeparatorSize } from './Separator.base';

/** The rule's thickness, design px. `xs` is the 1px hairline. */
export const THICKNESS_PX: Record<SeparatorSize, number> = {
  xs: 1,
  sm: 2,
  md: 3,
  lg: 4,
  xl: 6,
};

/** The margin a size gives on the crossing axis, design px. */
export const MARGIN_PX: Record<SeparatorSize, number> = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

/** The least a labelled vertical separator's rule is, design px. */
export const LABELLED_RULE_MIN_PX = 16;

export const separatorThickness = (size: SeparatorSize): number => THICKNESS_PX[size] ?? THICKNESS_PX.md;

/** An explicit `margin` wins; otherwise the size picks one. */
export const separatorMargin = (size: SeparatorSize, margin?: number | string): number | string =>
  margin ?? MARGIN_PX[size] ?? MARGIN_PX.md;

/**
 * Whether a set `length` is a fraction of the parent rather than a fixed
 * extent: a number of 1 or less, or any string that carries a percentage
 * (`'50%'`, `'calc(50% - 8px)'`).
 */
export const isRelativeLength = (length: number | string): boolean =>
  typeof length === 'number' ? length <= 1 : length.includes('%');
