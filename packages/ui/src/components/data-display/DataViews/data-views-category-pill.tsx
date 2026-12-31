"use client";

import { useDataViewsCopy } from "./data-views-copy-context";
import { CategorySelect } from "../../form/CategorySelect";
import { MultiSelectDropdown } from "../../layout/ContentToolbar";
import { emitPillDiff, toCategoryOption } from "./data-views-pill-diff";

import type { FilterFieldConfig } from "./data-views-types";

// Re-exported: the diff moved to its own file, and its importers keep their path.
export { emitPillDiff };

interface PillControlProps<T extends Record<string, unknown>> {
  fieldId: string;
  pill: FilterFieldConfig<T>;
  selected: string[];
  onTogglePill: (fieldId: string, value: string, checked: boolean) => void;
  onClearField: (fieldId: string) => void;
  onOpenChange?: (open: boolean) => void;
  /** The bar has a bound pill (`hasBoundPill`): this one keeps its face while open. */
  holdsStill?: boolean;
  testIdPrefix: string;
  /**
   * Overrides the `<prefix>-filter-<id>` test id — the "Mais" panel keys its
   * fields `<prefix>-more-<id>` so a spec can tell which surface it drove.
   */
  testId?: string;
  /** `stacked` in the filter panel, `pill` on the inline bar. */
  layout?: "stacked" | "pill";
}

/**
 * One filter pill: the hierarchical category tree, or the flat multi-select.
 *
 * A category set nests, and flattening it into one list is what made "Massas"
 * (mercearia) indistinguishable from "Massas" (pratos principais). `control:
 * "category"` opts a field into the tree, which shows each hit under its parent.
 *
 * {@link FilterFieldConfig.allowParentSelection} decides whether a parent row is
 * itself tickable. It is forwarded rather than fixed here because it is a
 * per-SCREEN question: a filter over a catalogue where products sit on leaves
 * wants "the whole category" as one click, while one whose parents are pure
 * grouping would only offer a tick that means nothing.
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
