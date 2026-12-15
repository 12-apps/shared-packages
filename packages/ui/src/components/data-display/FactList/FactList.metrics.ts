/** Between the label column and the values, in spacing units. */
export const FACT_LIST_COLUMN_GAP = 2;
/** Between one pair and the next, in spacing units, in both layouts. */
export const FACT_LIST_ROW_GAP = 1.25;
/** Between a label and the value under it, stacked, in spacing units. */
export const FACT_LIST_STACKED_GAP = 0.25;

/** Whether a box of `width` stacks its pairs. Unmeasured (`null`) stacks, the narrow default. */
export function factListStacks(width: number | null, stackBelow: number): boolean {
  return width === null || width < stackBelow;
}
