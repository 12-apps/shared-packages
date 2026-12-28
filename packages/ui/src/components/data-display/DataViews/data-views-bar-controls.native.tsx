/**
 * The filter bar's two bare affordances on the native renderer (the web's are
 * `data-views-bar-controls.tsx`): "Limpar", which clears every filter, and the
 * way out of a search takeover. Neither opens anything, so both are flat text
 * buttons in the quiet neutral ink, never an outlined pill that would read as
 * one more filter.
 *
 * Where the web puts a tooltip on an icon-only control, the native control
 * carries the word as its accessible name: a phone has no hover, and a screen
 * reader reads the name either way.
 */
import type * as React from "react";

import { useDataViewsCopy } from "./data-views-copy-context";
import type { InlineLevel } from "../../../platform/inline-level";
import CloseRounded from "../../../icons/glyphs/CloseRounded";
import FilterAltOffRounded from "../../../icons/glyphs/FilterAltOffRounded";
import { Icon } from "../../../icons/Icon.native";
import { Button } from "../../form/Button/index.native";

export { useBarFrozen } from "./data-views-bar-frozen";

/**
 * "Limpar" — one tap back to the unfiltered list, present only while
 * something is applied. On the compact rung it drops its label and keeps the
 * whole phrase ("Limpar filtros") as its accessible name.
 *
 * The web also drops the label while a panel is open and the row cuts it
 * (`useCutByRow`); that check reads the DOM's boxes, and the native bar never
 * squeezes the button (`Button` does not shrink), so it has no counterpart.
 */
export function ClearAllControl({
  onClearAll,
  compact,
  testIdPrefix,
}: {
  onClearAll: () => void;
  compact: boolean;
  testIdPrefix: string;
  /** The web's freeze signal (`useCutByRow`); accepted for the shared call site, unused here. */
  frozen?: boolean;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Button
      variant="text"
      size="sm"
      color="neutral"
      icon={<Icon glyph={FilterAltOffRounded} size="sm" color="inherit" />}
      onClick={onClearAll}
      aria-label={copy.filters.clearAll}
      dataTestId={`${testIdPrefix}-clear-all`}
    >
      {compact ? null : copy.filters.clear}
    </Button>
  );
}
(ClearAllControl as InlineLevel).inlineLevel = false;

/**
 * The way out of a search takeover: a phone has no Escape key, and without it
 * the takeover is a one-way door onto a bar with no filters on it.
 */
export function CloseSearchControl({
  onClose,
  testIdPrefix,
}: {
  onClose: () => void;
  testIdPrefix: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Button
      variant="text"
      size="sm"
      color="neutral"
      icon={<Icon glyph={CloseRounded} size="sm" color="inherit" />}
      onClick={onClose}
      aria-label={copy.search.close}
      dataTestId={`${testIdPrefix}-search-close`}
    />
  );
}
(CloseSearchControl as InlineLevel).inlineLevel = false;
