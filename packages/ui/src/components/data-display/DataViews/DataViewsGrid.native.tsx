import type { InlineLevel } from "../../../platform/inline-level";

import { useNativeColumnBuilders } from "./data-views-columns.native";
import {
  useVisibleRowsNotifier,
  type DataViewsGridProps,
} from "./data-views-grid.core";
import { GridShell } from "./data-views-grid-parts.native";
import { useDataViewsStateCore } from "./use-data-views-state.core";
import { ownWords } from "../../../platform/words-around";

export type { DataViewsGridProps } from "./data-views-grid.core";

/**
 * The DataViews table on the native renderer: the web's controller
 * (`useDataViewsStateCore`) with the native column builders, drawn by the
 * native `GridShell`. The props are the web's; what a native screen does not
 * draw is in `NATIVE-NOTES.md`.
 */
export function DataViewsGrid<T extends Record<string, unknown>>(
  props: DataViewsGridProps<T>,
): React.JSX.Element {
  // Forwarded whole, as on the web: this only adds the controller.
  const { rangeFields = [], testIdPrefix = "table" } = props;
  const controller = useDataViewsStateCore(
    { ...props, rangeFields, testIdPrefix },
    useNativeColumnBuilders(),
  );
  useVisibleRowsNotifier(controller.matched, props.onVisibleRowsChange);
  return ownWords(
    <GridShell
      {...props}
      c={controller}
      rangeFields={rangeFields}
      testIdPrefix={testIdPrefix}
    />
  );
}
(DataViewsGrid as InlineLevel).inlineLevel = false;
