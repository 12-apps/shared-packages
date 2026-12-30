import { useState } from "react";

import { isRangeSet, rangeChipLabel } from "./data-views-range-values";

import type { RangeFieldConfig, RangeValue } from "./data-views-types";

const rangeText = <T extends Record<string, unknown>>(field: RangeFieldConfig<T>, value: RangeValue): string =>
  isRangeSet(value) ? rangeChipLabel(field, value) : field.label;

/**
 * The window a range pill draws. One that `holdsStill` keeps, until its panel
 * closes, the window it opened with, as the bar's other pills keep their face
 * (`heldPillFace`): the row around it is not measured while the panel is open.
 */
export function useHeldRange<T extends Record<string, unknown>>(
  field: RangeFieldConfig<T>,
  value: RangeValue,
  holdsStill?: boolean,
): {
  drawn: RangeValue;
  /** The accessible name, while the drawn text is behind the window applied. */
  spoken: string | undefined;
  hold: () => void;
  release: () => void;
} {
  const [opened, setOpened] = useState<RangeValue | null>(null);
  const drawn = opened ?? value;
  const now = rangeText(field, value);
  return {
    drawn,
    spoken: now === rangeText(field, drawn) ? undefined : now,
    hold: () => {
      if (holdsStill) setOpened(value);
    },
    release: () => setOpened(null),
  };
}
