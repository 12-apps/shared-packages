/**
 * Where the scope tabs go, and when they do not go at all, on the native
 * renderer (the web's is `data-views-scope-tabs.tsx`): absent when the board
 * already shows the same partition, a column per value beside a tab per value.
 */
import type * as React from "react";

import { useDataViewsLayout } from "./data-views-layout-context.native";
import { DataViewsScopeTabs, type ScopeConfig } from "./data-views-scopes.native";
import type { InlineLevel } from "../../../platform/inline-level";

export interface ScopeTabsSlotProps {
  scopes: ScopeConfig[];
  scopeFieldId?: string;
  board?: { groupBy: string };
  /** The lit tab; `null` lights none (several scopes are active). */
  value?: string | null;
  onChange: (id: string) => void;
  counts?: Record<string, number>;
  testIdPrefix: string;
}

/** The scope tabs below the toolbar, unless a board grouped by the same field owns that partition. */
export function ScopeTabsSlot({
  scopes,
  scopeFieldId,
  board,
  value,
  onChange,
  counts,
  testIdPrefix,
}: ScopeTabsSlotProps): React.JSX.Element | null {
  const { layout } = useDataViewsLayout();
  const boardOwnsThisPartition = layout === "board" && Boolean(scopeFieldId) && scopeFieldId === board?.groupBy;
  if (boardOwnsThisPartition) return null;
  return (
    <DataViewsScopeTabs scopes={scopes} value={value} onChange={onChange} counts={counts} testIdPrefix={testIdPrefix} />
  );
}
(ScopeTabsSlot as InlineLevel).inlineLevel = false;
