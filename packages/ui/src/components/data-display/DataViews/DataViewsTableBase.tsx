"use client";

import { DataViewsGrid } from "./DataViewsGrid";
import { DeleteViewDialog } from "./DeleteViewDialog";
import { useTableBaseController, type DataViewsTableBaseProps } from "./data-views-table-base.core";
import { ViewDialogs, ViewMutationErrorAlert } from "./data-views-table-parts";
import { ownWords } from "../../../platform/words-around";

export type { DataViewsTableBaseProps } from "./data-views-table-base.core";

/**
 * The reusable admin table (FUT-89): the DataViews grid plus the full saved-views
 * experience — a views dropdown, a save/edit modal (with preview), and a manage
 * dialog. Framework-agnostic: saved-view persistence and router side-effects are
 * INJECTED (`persistence`, `router`, `initialViewId`) so the host app wires them
 * to its backend + framework router. A default view auto-applies on load; applying
 * a view restores its filters + columns + sort. Each table supplies its own columns
 * + filter fields; everything else is shared.
 */
export function DataViewsTableBase<T extends Record<string, unknown>>(
  props: DataViewsTableBaseProps<T>,
): React.JSX.Element {
  // The saved-views sequence is shared with the native table: see
  // `useTableBaseController`. This component only draws it.
  const tb = useTableBaseController(props);
  const { ctl, testIdPrefix } = tb;

  // Forwarded as a whole rather than restated name-by-name twice (as in
  // DataViewsGrid): this component only ADDS the saved-views chrome, and a
  // 30-name destructure repeated in the JSX is exactly where a newly added prop
  // silently stops being passed on.
  return ownWords(
    <>
      <ViewMutationErrorAlert error={ctl.mutationError} onClose={ctl.clearMutationError} testIdPrefix={testIdPrefix} />
      <DataViewsGrid<T>
        {...props}
        server={tb.server}
        testIdPrefix={testIdPrefix}
        appliedState={ctl.applied}
        syncState={tb.syncState}
        onStateChange={tb.noteState}
        // The saved-views menu is NOT a toolbar control any more: it lives in
        // the Exibir panel's VISÃO header, passed through `displayView`.
        displayView={tb.displayView}
      />
      <ViewDialogs<T> {...tb.dialogs} />
      <DeleteViewDialog
        view={tb.pendingDelete}
        onClose={tb.onCloseDelete}
        onConfirm={tb.onConfirmDelete}
        testIdPrefix={testIdPrefix}
      />
    </>
  );
}
