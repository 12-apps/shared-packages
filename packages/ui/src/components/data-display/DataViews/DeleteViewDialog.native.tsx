import * as React from "react";

import { Dialog, DialogContent } from "../../feedback/Dialog/index.native";
import { Button } from "../../form/Button/index.native";
import { Stack } from "../../layout/Stack/index.native";
import { Text } from "../../typography/Text/index.native";
import type { InlineLevel } from "../../../platform/inline-level";

import { useDataViewsCopy } from "./data-views-copy-context";
import type { SavedViewSummary } from "./data-views-types";

export interface DeleteViewDialogProps {
  /** The view about to go; `null` draws nothing. */
  view: SavedViewSummary | null;
  onClose: () => void;
  onConfirm: (view: SavedViewSummary) => void;
  /** What this table holds, for the "your records are safe" line. */
  entityLabel?: string;
  testIdPrefix?: string;
}

/**
 * The native confirmation in front of "Excluir visão" (FUT-7936): the web
 * dialog's words, in the same order, on the native `Dialog`. It names the
 * view, says the records are untouched, and warns apart when the view is
 * shared. The header's close button and the device's back button both call
 * `onClose`; the dialog draws no way out of its own.
 */
export function DeleteViewDialog({
  view,
  onClose,
  onConfirm,
  entityLabel,
  testIdPrefix = "view",
}: DeleteViewDialogProps): React.JSX.Element | null {
  const copy = useDataViewsCopy();
  if (!view) return null;
  return (
    <Dialog
      open
      onClose={onClose}
      title={copy.deleteView.title}
      size="sm"
      showCloseButton
      dataTestId={`${testIdPrefix}-delete-modal`}
    >
      <DialogContent>
        <Stack gap={1.5}>
          <Text variant="body" testID={`${testIdPrefix}-delete-target`}>
            {copy.deleteView.target(view.name)}
          </Text>

          {view.shared && (
            <Text variant="body" color="warning" testID={`${testIdPrefix}-delete-shared`}>
              {copy.deleteView.sharedWarning}
            </Text>
          )}

          <Text variant="body" color="secondary">
            {copy.deleteView.rowsUnaffected(entityLabel ?? copy.deleteView.entityFallback)}
          </Text>

          <Stack direction="row" gap={1.5} justify="end" wrap pt={0.5}>
            <Button variant="text" color="neutral" onClick={onClose} dataTestId={`${testIdPrefix}-delete-cancel`}>
              {copy.deleteView.cancel}
            </Button>
            <Button color="danger" onClick={() => onConfirm(view)} dataTestId={`${testIdPrefix}-delete-confirm`}>
              {copy.deleteView.confirm}
            </Button>
          </Stack>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}

// A modal: it lays out nothing in the row that opens it.
(DeleteViewDialog as InlineLevel).inlineLevel = false;
