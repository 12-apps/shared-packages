/** THE STAT TILE'S NUMBERS, both renderers read them: px, or spacing units where it says so. */
export const STAT_CARD_METRICS = {
  /** Spacing units: inside the tile, between its lines, and between the icon and the label. */
  padding: 2,
  gap: 0.5,
  labelGap: 1,
  /** The delta's arrow. */
  arrow: 16,
  valueSkeletonHeight: 28,
  valueSkeletonWidth: '60%',
  deltaSkeletonHeight: 16,
  deltaSkeletonWidth: '40%',
  skeletonRadius: 4,
} as const;
