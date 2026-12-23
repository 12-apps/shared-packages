/**
 * Responsive mode's one rule, for both renderers: which columns a narrow
 * window hides. The web reads the width class from its media queries
 * (`Table.hooks.ts`), native from the window's width (`tableWidthClass`).
 */
import { BREAKPOINTS, isBreakpointDown } from '../../../tokens/breakpoints';

/** Narrower than `md` is a phone, narrower than `lg` a tablet. */
export type TableWidthClass = 'mobile' | 'tablet' | 'wide';

/** The class a window `width` wide falls in, by the shared breakpoints. */
export const tableWidthClass = (width: number): TableWidthClass => {
  if (isBreakpointDown(width, BREAKPOINTS.md)) return 'mobile';
  if (isBreakpointDown(width, BREAKPOINTS.lg)) return 'tablet';
  return 'wide';
};

/** The web's two media queries as one class: a phone wins over a tablet. */
export const widthClassOf = (isMobile: boolean, isTablet: boolean): TableWidthClass => {
  if (isMobile) return 'mobile';
  return isTablet ? 'tablet' : 'wide';
};

/** What each class divides the column count by: half hidden on a phone, a third on a tablet, none wide. */
const HIDDEN_DIVISOR: Readonly<Record<TableWidthClass, number>> = { mobile: 2, tablet: 3, wide: Infinity };

/**
 * The indexes of the columns to hide: the lowest-priority ones (the HIGHEST
 * numbers), `floor(count / divisor)` of them. No priorities hides nothing.
 */
export const priorityHidden = (
  priorities: readonly number[] | undefined,
  columnCount: number,
  widthClass: TableWidthClass,
): number[] => {
  if (!priorities) return [];
  return priorities
    .map((priority, index) => ({ priority, index }))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, Math.floor(columnCount / HIDDEN_DIVISOR[widthClass]))
    .map(item => item.index);
};

/**
 * Whether the class hides any column at all: what the column menu hangs on,
 * so it stays once the caller has shown every hidden column again (FUT-8634).
 */
export const hasHideableColumns = (
  priorities: readonly number[] | undefined,
  columnCount: number,
  widthClass: TableWidthClass,
): boolean => priorityHidden(priorities, columnCount, widthClass).length > 0;
