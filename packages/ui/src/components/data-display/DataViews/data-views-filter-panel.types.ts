/**
 * What drives the filter panel, the filter dialog and the inline bar, on the
 * web and native renderers alike. No DOM, no MUI.
 */
import type {
  FilterFieldConfig,
  QuickFilterConfig,
  RangeFieldConfig,
  RangeValue,
} from "./data-views-types";

export interface GridFilterPanelProps<T extends Record<string, unknown>> {
  testIdPrefix: string;
  search: string;
  /** Draw no search box — see `DataViewsGrid`. */
  hideSearch?: boolean;
  fields: FilterFieldConfig<T>[];
  rangeFields: RangeFieldConfig<T>[];
  pills: Record<string, string[]>;
  ranges: Record<string, RangeValue>;
  onSearchChange: (value: string) => void;
  onTogglePill: (fieldId: string, value: string, checked: boolean) => void;
  onChangeRange: (fieldId: string, range: RangeValue) => void;
  onClearField: (fieldId: string) => void;
  onClearAll: () => void;
  /**
   * Changes on every clear-all, from any surface (`useClearFilters`). The
   * controls are keyed on it, so a clear also empties a field holding text the
   * filter never applied — a refused day under an open range (FUT-4144).
   */
  clearKey?: number;
}

/**
 * What the inline filter bar's controls take, beside the measured split each
 * renderer types its own way (the web's carries the row's `barRef`).
 */
export type InlineFilterControlsBaseProps<T extends Record<string, unknown>> = Pick<
  GridFilterPanelProps<T>,
  | "testIdPrefix"
  | "search"
  | "hideSearch"
  | "pills"
  | "ranges"
  | "onSearchChange"
  | "onTogglePill"
  | "onChangeRange"
  | "onClearField"
  | "onClearAll"
> & {
  /** Changes on every clear-all; the "Mais" fields are keyed on it (FUT-4144). */
  clearKey?: number;
  /** Presses or releases a quick chip — see `QuickFilterConfig`. */
  onToggleQuick?: (quick: QuickFilterConfig) => void;
  /** How many filters are applied — decides whether "Limpar" is on the bar at all. */
  activeFilterCount: number;
  /** Reports a control opening/closing so the shell can freeze the measurement. */
  onControlOpenChange?: (open: boolean) => void;
};
