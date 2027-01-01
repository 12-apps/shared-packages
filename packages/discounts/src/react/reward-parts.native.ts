import { useMeasure, type UseMeasure } from "@12-apps/ui/layout/WidthQuery";

import { FALLBACK_PART_PX, type RewardMeasure } from "./reward-parts.types";

/**
 * A device's half of the reward's measuring (`reward-parts.types`; a browser's
 * is `reward-parts.ts`): the box's width from its layout event. A device has
 * no hidden copy of a label to measure, so the parts keep the fallback, and
 * until the first layout the box counts as narrow: one column and a select,
 * which is what a phone ends with.
 */
export function useRewardParts(count: number): RewardMeasure<UseMeasure["measureProps"]> {
  const { measureProps, width } = useMeasure();
  return { measureProps, width: width ?? 0, needed: count * FALLBACK_PART_PX };
}
