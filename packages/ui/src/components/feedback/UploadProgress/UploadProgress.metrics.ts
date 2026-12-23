/** The numbers both renderers read (see `NATIVE.md`, "Numbers"): design px, or spacing units where the name says so. */
export const UPLOAD_PROGRESS_METRICS = {
  spinnerSize: 16,
  spinnerThickness: 5,
  /** Between the word's row, the bar and the time; none while the word is hidden. */
  columnGapUnits: 0.5,
  rowGapUnits: 1,
} as const;
