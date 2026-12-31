/**
 * One filter pill on the native renderer (the web's is
 * `data-views-category-pill.tsx`): the hierarchical category tree, or the flat
 * multi-select. Both write the filter through the one `onTogglePill` channel;
 * the tree's whole-array answer is diffed by the shared `emitPillDiff`.
 */
import type * as React from "react";

import { useDataViewsCopy } from "./data-views-copy-context";
import { emitPillDiff, toCategoryOption } from "./data-views-pill-diff";
import type { FilterFieldConfig } from "./data-views-types";
import type { InlineLevel } from "../../../platform/inline-level";
import { CategorySelect } from "../../form/CategorySelect/index.native";
import { MultiSelectDropdown } from "../../layout/ContentToolbar/index.native";

/** Props of {@link PillControl}: the web's. */
export interface PillControlProps<T extends Record<string, unknown>> {
  fieldId: string;
  pill: FilterFieldConfig<T>;
  selected: string[];
  onTogglePill: (fieldId: string, value: string, checked: boolean) => void;
  onClearField: (fieldId: string) => void;
  onOpenChange?: (open: boolean) => void;
  /** The bar has a bound pill (`hasBoundPill`): this one keeps its face while open. */
  holdsStill?: boolean;
  testIdPrefix: string;
  /** Overrides the `<prefix>-filter-<id>` test id ("Mais" keys its fields `<prefix>-more-<id>`). */
  testId?: string;
  /** `stacked` in the filter panel, `pill` on the inline bar. */
  layout?: "stacked" | "pill";
}

/**
 * The pill: `control: "category"` opts a field into the tree, which shows each
 * hit under its parent; every other field is the flat multi-select.
 */
export function PillControl<T extends Record<string, unknown>>({
  fieldId,
  pill,
  selected,
  onTogglePill,
  onClearField,
  onOpenChange,
  holdsStill,
  testIdPrefix,
  testId = `${testIdPrefix}-filter-${fieldId}`,
  layout = "pill",
}: PillControlProps<T>): React.JSX.Element {
  const copy = useDataViewsCopy();
  if (pill.control === "category") {
    return (
      <CategorySelect
        copy={copy.categorySelect}
        placeholder={pill.label}
        label={layout === "stacked" ? pill.label : undefined}
        fullWidth={layout === "stacked"}
        options={pill.options.map(toCategoryOption)}
        allowParentSelection={pill.allowParentSelection ?? false}
        value={selected}
        onChange={(next) => emitPillDiff(fieldId, selected, next, onTogglePill)}
        dataTestId={testId}
      />
    );
  }
  return (
    <MultiSelectDropdown
      extraOptionsHeading={copy.filters.optionsHeading}
      clearText={copy.filters.clear}
      clearLabel={copy.filters.clearRange(pill.label)}
      label={pill.label}
      options={pill.options}
      selected={new Set(selected)}
      onToggle={(value, checked) => onTogglePill(fieldId, value, checked)}
      onClear={() => onClearField(fieldId)}
      allLabel={copy.filters.allOption}
      searchable={pill.searchEnabled ? true : undefined}
      searchPlaceholder={copy.filters.optionSearchPlaceholder}
      noResultsLabel={copy.filters.optionsEmpty}
      layout={layout}
      namesSelection={pill.bindsScopes}
      holdsStill={holdsStill}
      onOpenChange={onOpenChange}
      data-testid={testId}
    />
  );
}
// The bar's pill sits in a line; the panel's stacked field is a block.
(PillControl as InlineLevel).inlineLevel = ({ layout }) => layout !== "stacked";
