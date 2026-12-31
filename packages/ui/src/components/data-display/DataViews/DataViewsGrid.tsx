"use client";

import { GridShell } from "./data-views-grid-parts";
import { useVisibleRowsNotifier, type DataViewsGridProps } from "./data-views-grid.core";
import { useDataViewsState } from "./use-data-views-state";
import { ownWords } from "../../../platform/words-around";

/**
 * The reusable admin DataViews table (FUT-88): the shared ContentToolbar +
 * TableFilter panel over `@12-apps/ui` DataGrid. State + derived data live in
 * {@link useDataViewsState}; the render lives in `GridShell`. This component just
 * connects the two. Reused across every admin list page.
 */
export function DataViewsGrid<T extends Record<string, unknown>>(
  props: DataViewsGridProps<T>,
): React.JSX.Element {
  // Forwarded as a whole rather than restated name-by-name twice: this component
  // only ADDS the controller, and a 25-name destructure repeated in the JSX is
  // where a newly added prop silently stops being passed on.
  const { rangeFields = [], testIdPrefix = "table" } = props;
  const controller = useDataViewsState({ ...props, rangeFields, testIdPrefix });
  useVisibleRowsNotifier(controller.matched, props.onVisibleRowsChange);
  return ownWords(<GridShell {...props} c={controller} rangeFields={rangeFields} testIdPrefix={testIdPrefix} />);
}
