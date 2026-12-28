import { Alert } from "../Alert/index.native";

import { useDataViewsCopy } from "./data-views-copy-context";
import type {
  DataViewColumn,
  DataViewState,
  FilterFieldConfig,
  SavedViewSummary,
} from "./data-views-types";
import { ManageViewsDialog } from "./ManageViewsDialog.native";
import type { SaveViewPayload } from "./save-view-payload";
import { SaveViewModal } from "./SaveViewModal.native";

/**
 * A rejected pin/share/default/delete surfaced inline (FUT-100), as on the web:
 * the views list closes on press, so this Alert is the only signal that
 * survives the action. The web's `ViewsMenuSlot` is not ported: a native host
 * reaches the saved views through the display panel's views list.
 */
export function ViewMutationErrorAlert({
  error,
  onClose,
  testIdPrefix,
}: {
  error: string | null;
  onClose: () => void;
  testIdPrefix: string;
}): React.JSX.Element | null {
  const copy = useDataViewsCopy();
  if (!error) {
    return null;
  }
  return (
    <Alert
      variant="danger"
      title={copy.nav.updateFailed}
      description={error}
      closable
      closeLabel={copy.nav.dismissError}
      onClose={onClose}
      testID={`${testIdPrefix}-views-mutation-error`}
    />
  );
}

interface ViewDialogsProps<T extends Record<string, unknown>> {
  saveOpen: boolean;
  onCloseSave: () => void;
  currentState: DataViewState;
  fields: FilterFieldConfig<T>[];
  columns: DataViewColumn<T>[];
  editing: SavedViewSummary | null;
  onSave: (payload: SaveViewPayload) => Promise<void>;
  manageOpen: boolean;
  onCloseManage: () => void;
  views: SavedViewSummary[];
  onEditFromManage: (view: SavedViewSummary) => void;
  onDelete: (view: SavedViewSummary) => void;
  testIdPrefix: string;
}

/** The save-view modal and the manage-views dialog (FUT-89), the native twins of the web's. */
export function ViewDialogs<T extends Record<string, unknown>>({
  saveOpen,
  onCloseSave,
  currentState,
  fields,
  columns,
  editing,
  onSave,
  manageOpen,
  onCloseManage,
  views,
  onEditFromManage,
  onDelete,
  testIdPrefix,
}: ViewDialogsProps<T>): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <>
      {/* Keyed by the view being edited, as on the web: the form seeds its
          fields on mount, so a modal kept from a previous open would reuse them. */}
      <SaveViewModal<T>
        key={editing ? `edit-${editing.id}` : "create"}
        open={saveOpen}
        onClose={onCloseSave}
        currentState={currentState}
        fields={fields}
        columns={columns}
        editing={editing}
        onSave={onSave}
        testIdPrefix={`${testIdPrefix}-views`}
      />
      <ManageViewsDialog
        confirmCopy={copy.confirmAction}
        open={manageOpen}
        onClose={onCloseManage}
        views={views}
        onEdit={onEditFromManage}
        onDelete={onDelete}
        testIdPrefix={`${testIdPrefix}-views`}
      />
    </>
  );
}
