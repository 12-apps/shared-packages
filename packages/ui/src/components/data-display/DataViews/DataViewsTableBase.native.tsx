import { useState } from "react";

import type { InlineLevel } from "../../../platform/inline-level";

import { DataViewsGrid } from "./DataViewsGrid.native";
import { DeleteViewDialog } from "./DeleteViewDialog.native";
import {
  buildDisplayView,
  resolveInitialView,
  useDirtyTracking,
  type DataViewsTableBaseProps,
} from "./data-views-table-base.core";
import {
  ViewDialogs,
  ViewMutationErrorAlert,
} from "./data-views-table-parts.native";
import type { SavedViewSummary } from "./data-views-types";
import { useUrlEchoGuard, useUrlSyncState } from "./data-views-url-echo";
import {
  useSavedViewsController,
  type SavedViewsController,
} from "./use-saved-views-controller";

export type { DataViewsTableBaseProps } from "./data-views-table-base.core";

/**
 * The reusable admin table (FUT-89) on the native renderer: the native DataViews grid plus the full saved-views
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
  // Forwarded as a whole rather than restated name-by-name twice (as in
  // DataViewsGrid): this component only ADDS the saved-views chrome, and a
  // 30-name destructure repeated in the JSX is exactly where a newly added prop
  // silently stops being passed on.
  const {
    initialViewId = null,
    persistence,
    router,
    columns,
    fields,
    testIdPrefix = "table",
    views,
    server,
    initialState,
  } = props;
  const initialView = resolveInitialView(views, initialViewId);
  const columnIds = columns.map((col) => col.id);
  const ctl = useSavedViewsController(
    persistence,
    router,
    columnIds,
    views,
    initialView,
    initialState,
  );
  // Unsaved-changes flag for the Exibir panel. Set from `onStateChange` rather
  // than derived in render because the live state lives in a REF (the grid owns
  // it); the equality bail-out in `setDirty` is what stops the update loop.
  const { dirty, noteState, markSaved } = useDirtyTracking(ctl);
  // Deleting a saved view is confirmed, not immediate — see `DeleteViewDialog`.
  const { displayView, pendingDelete, setPendingDelete } = useDisplayView(
    ctl,
    views,
    dirty,
  );
  // Server-mode lists re-apply URL-derived controls on back/forward (not just
  // the mount seed), but never the grid's own query echoing back through the URL.
  const echo = useUrlEchoGuard(server);
  const syncState = useUrlSyncState(
    echo.server,
    initialState,
    echo.consumeEcho,
  );

  return (
    <>
      <ViewMutationErrorAlert
        error={ctl.mutationError}
        onClose={ctl.clearMutationError}
        testIdPrefix={testIdPrefix}
      />
      <DataViewsGrid<T>
        {...props}
        server={echo.server}
        testIdPrefix={testIdPrefix}
        appliedState={ctl.applied}
        syncState={syncState}
        onStateChange={noteState}
        // The saved-views menu is NOT a toolbar control any more: it lives in
        // the Exibir panel's VISÃO header, passed through `displayView`.
        displayView={displayView}
      />
      {renderViewDialogs(ctl, fields, columns, views, testIdPrefix, markSaved)}
      <DeleteViewDialog
        view={pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={(view) => {
          void ctl.handleDelete(view);
          setPendingDelete(null);
        }}
        testIdPrefix={testIdPrefix}
      />
    </>
  );
}

/**
 * The Exibir panel's saved-views header, with the view a delete waits to be
 * confirmed for. The view the panel's "Redefinir" restores is the applied one,
 * or the built-in "Visão principal" when none is.
 */
function useDisplayView(
  ctl: SavedViewsController,
  views: SavedViewSummary[],
  dirty: boolean,
): {
  displayView: ReturnType<typeof buildDisplayView>;
  pendingDelete: SavedViewSummary | null;
  setPendingDelete: (view: SavedViewSummary | null) => void;
} {
  const [pendingDelete, setPendingDelete] = useState<SavedViewSummary | null>(
    null,
  );
  const activeView = views.find((view) => view.name === ctl.activeViewName);
  const displayView = buildDisplayView({
    ctl,
    views,
    activeView,
    dirty,
    onRequestDelete: setPendingDelete,
  });
  return { displayView, pendingDelete, setPendingDelete };
}

/** The save + manage saved-view dialogs, split out to keep the base thin. */
function renderViewDialogs<T extends Record<string, unknown>>(
  ctl: SavedViewsController,
  fields: DataViewsTableBaseProps<T>["fields"],
  columns: DataViewsTableBaseProps<T>["columns"],
  views: SavedViewSummary[],
  testIdPrefix: string,
  onSaved: () => void,
): React.JSX.Element {
  return (
    <ViewDialogs<T>
      saveOpen={ctl.saveOpen}
      onCloseSave={ctl.closeSave}
      currentState={ctl.editing ? ctl.editing.state : ctl.currentRef.current}
      fields={fields}
      columns={columns}
      editing={ctl.editing}
      onSave={async (payload) => {
        await ctl.handleSave(payload);
        // The saved state is the clean one from here on.
        onSaved();
      }}
      manageOpen={ctl.manageOpen}
      onCloseManage={() => ctl.setManageOpen(false)}
      views={views}
      onEditFromManage={ctl.editFromManage}
      onDelete={(view) => void ctl.handleDelete(view)}
      testIdPrefix={testIdPrefix}
    />
  );
}
(DataViewsTableBase as InlineLevel).inlineLevel = false;
