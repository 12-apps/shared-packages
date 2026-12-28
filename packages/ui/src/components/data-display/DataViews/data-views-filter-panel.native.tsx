/**
 * The filter PANEL on the native renderer (the web's is
 * `data-views-filter-panel.tsx`): the keyword, one field per facet and one per
 * range, in the slide-in `TableFilter.Panel` beside the grid or, below the
 * inline breakpoint, in a `StackedModal`.
 *
 * Both surfaces key their fields on `clearKey`, so a clear-all also drops what
 * was typed but not yet committed: a half-typed keyword or range bound.
 */
import * as React from "react";

import { PillControl } from "./data-views-category-pill.native";
import { useDataViewsCopy } from "./data-views-copy-context";
import type { GridFilterPanelProps } from "./data-views-filter-panel.types";
import { CLEAR_TAP_HEIGHT } from "./data-views-more-fields.native";
import { PanelRangeField } from "./data-views-range-pill.native";
import type { FilterFieldConfig } from "./data-views-types";
import type { InlineLevel } from "../../../platform/inline-level";
import { StackedModal, StackedModalContent } from "../../feedback/StackedModal/index.native";
import { Button } from "../../form/Button/index.native";
import { Box } from "../../layout/Box/Box.native";
import { TableFilter } from "../../layout/TableFilter/index.native";

export type { GridFilterPanelProps } from "./data-views-filter-panel.types";

/** One facet: the stacked pill for a searchable, multi-select or category field, else the checkbox list. */
function PillField<T extends Record<string, unknown>>({
  field,
  selected,
  testIdPrefix,
  onTogglePill,
  onClearField,
}: {
  field: FilterFieldConfig<T>;
  selected: string[];
  testIdPrefix: string;
  onTogglePill: (fieldId: string, value: string, checked: boolean) => void;
  onClearField: (fieldId: string) => void;
}): React.JSX.Element {
  if (field.searchEnabled || field.control === "multiselect" || field.control === "category") {
    return (
      <PillControl
        fieldId={field.id}
        pill={field}
        selected={selected}
        onTogglePill={onTogglePill}
        onClearField={onClearField}
        testIdPrefix={testIdPrefix}
        layout="stacked"
      />
    );
  }
  return (
    <TableFilter.CheckboxField
      label={field.label}
      options={field.options}
      selected={new Set(selected)}
      onToggle={(value, checked) => onTogglePill(field.id, value, checked)}
      testId={`${testIdPrefix}-filter-${field.id}`}
    />
  );
}

/** The keyword, the facets and the ranges, the same on both surfaces. */
function FilterControls<T extends Record<string, unknown>>({
  testIdPrefix,
  search,
  hideSearch,
  fields,
  rangeFields,
  pills,
  ranges,
  onSearchChange,
  onTogglePill,
  onChangeRange,
  onClearField,
}: Omit<GridFilterPanelProps<T>, "onClearAll">): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <>
      {!hideSearch && (
        <TableFilter.Keyword
          value={search}
          onChange={onSearchChange}
          label={copy.search.allColumnsLabel}
          placeholder={copy.search.keywordPlaceholder}
          testId={`${testIdPrefix}-search-all`}
        />
      )}
      {(fields.length > 0 || rangeFields.length > 0) && (
        <TableFilter.Section title={copy.filters.panelTitle}>
          {fields.map((field) => (
            <PillField
              key={field.id}
              field={field}
              selected={pills[field.id] ?? []}
              testIdPrefix={testIdPrefix}
              onTogglePill={onTogglePill}
              onClearField={onClearField}
            />
          ))}
          {rangeFields.map((field) => (
            <PanelRangeField
              key={field.id}
              field={field}
              value={ranges[field.id] ?? {}}
              onChange={(range) => onChangeRange(field.id, range)}
              testId={`${testIdPrefix}-range-${field.id}`}
            />
          ))}
        </TableFilter.Section>
      )}
    </>
  );
}

/** The slide-in filter panel. Lives inside the host's `TableFilter`, which owns open and closed. */
export function GridFilterPanel<T extends Record<string, unknown>>(props: GridFilterPanelProps<T>): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <TableFilter.Panel
      onClearAll={props.onClearAll}
      clearTestId={`${props.testIdPrefix}-clear-filters`}
      ariaLabel={copy.filters.panelTitle}
    >
      <FilterControls key={props.clearKey} {...props} />
    </TableFilter.Panel>
  );
}
(GridFilterPanel as InlineLevel).inlineLevel = false;

/** Props of {@link FilterDialog}: the panel's, plus open and close. */
export interface FilterDialogProps<T extends Record<string, unknown>> extends GridFilterPanelProps<T> {
  open: boolean;
  onClose: () => void;
}

/**
 * The same controls in a `StackedModal`, for a screen too narrow for the panel
 * beside the grid. Like the panel it is drawn inside the host's `TableFilter`
 * root (the fields read its copy), as the web grid does. The modal draws its
 * own header (back and close), so nothing here dismisses it.
 */
export function FilterDialog<T extends Record<string, unknown>>({
  open,
  onClose,
  ...props
}: FilterDialogProps<T>): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <StackedModal
      open={open}
      onClose={onClose}
      navigationTitle={copy.filters.panelTitle}
      backLabel={copy.nav.goBack}
      modalId={`${props.testIdPrefix}-filters`}
      maxWidth="xs"
      dataTestId={`${props.testIdPrefix}-filter-dialog`}
    >
      <StackedModalContent>
        <Box direction="column" gap={2.5}>
          <Box direction="row" justify="end">
            <Button
              variant="text"
              size="xs"
              minTapHeight={CLEAR_TAP_HEIGHT}
              color="neutral"
              onClick={props.onClearAll}
              dataTestId={`${props.testIdPrefix}-clear-filters`}
            >
              {copy.filters.clearAllFilters}
            </Button>
          </Box>
          <FilterControls key={props.clearKey} {...props} />
        </Box>
      </StackedModalContent>
    </StackedModal>
  );
}
(FilterDialog as InlineLevel).inlineLevel = false;
