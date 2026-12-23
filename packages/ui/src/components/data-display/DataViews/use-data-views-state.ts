"use client";

import { useWebColumnBuilders } from "./data-views-columns";
import {
  useDataViewsStateCore,
  type DataViewsController,
  type UseDataViewsStateArgs,
} from "./use-data-views-state.core";

export type { DataViewsController, HideableColumn } from "./use-data-views-state.core";

/**
 * The web grid's view state: the shared core (use-data-views-state.core.ts)
 * with the MUI column builders bound.
 */
export function useDataViewsState<T extends Record<string, unknown>>(
  args: UseDataViewsStateArgs<T>,
): DataViewsController<T> {
  return useDataViewsStateCore(args, useWebColumnBuilders());
}
