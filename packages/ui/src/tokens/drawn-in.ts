import { alpha } from './color';

/** A hairline drawn on a fill in the `ink` of the words there. */
export const hairlineIn = (ink: string): string => alpha(ink, 0.4);

/** A row washed with `color`: under the pointer, selected, and both. */
export const rowWashes = (color: string): { hover: string; selected: string; selectedHover: string } => ({
  hover: alpha(color, 0.08),
  selected: alpha(color, 0.12),
  selectedHover: alpha(color, 0.16),
});
