import * as React from "react";

import type { ConfirmActionCopy } from "../../../copy";
import { ConfirmAction } from "../../feedback/ConfirmAction/index.native";
import { Dialog, DialogContent } from "../../feedback/Dialog/index.native";
import { Button } from "../../form/Button/index.native";
import { Box } from "../../layout/Box/index.native";
import { Stack } from "../../layout/Stack/index.native";
import { Text } from "../../typography/Text/index.native";
import type { InlineLevel } from "../../../platform/inline-level";

import { useDataViewsCopy } from "./data-views-copy-context";
import type { SavedViewSummary } from "./data-views-types";
import { viewTags } from "./manage-views-tags";

export interface ManageViewsDialogProps {
  /** The confirm dialog's words. REQUIRED: this package ships no default copy. */
  confirmCopy: ConfirmActionCopy;
  open: boolean;
  onClose: () => void;
  views: SavedViewSummary[];
  onEdit: (view: SavedViewSummary) => void;
  onDelete: (view: SavedViewSummary) => void;
  testIdPrefix?: string;
}

/** One saved view: its name, description and tags, and the owner-only actions. */
function ManageViewRow({
  view,
  onEdit,
  onDelete,
  testIdPrefix,
  confirmCopy,
}: {
  view: SavedViewSummary;
  onEdit: (view: SavedViewSummary) => void;
  onDelete: (view: SavedViewSummary) => void;
  testIdPrefix: string;
  confirmCopy: ConfirmActionCopy;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  const tags = viewTags(view, copy.manageViews);
  return (
    // The actions sit under the words, not beside them: at 320 px two text
    // buttons beside the name left the description a 90 px column.
    <Stack gap={0.5} testID={`${testIdPrefix}-manage-row-${view.id}`}>
      <Box minWidth={0}>
        <Text variant="body" size="sm" weight="semibold">
          {view.name}
        </Text>
        {view.description ? (
          <Text variant="caption" color="secondary">
            {view.description}
          </Text>
        ) : null}
        {tags.length > 0 && (
          <Text variant="caption" color="secondary">
            {tags.join(" · ")}
          </Text>
        )}
      </Box>
      {view.isOwner && (
        <Stack direction="row" gap={1}>
          <Button variant="text" size="sm" onClick={() => onEdit(view)} dataTestId={`${testIdPrefix}-manage-edit-${view.id}`}>
            {copy.manageViews.edit}
          </Button>
          {/* Confirm-gated (FUT-546), as on the web: a saved view is a filter
              set somebody built by hand, and there is no undo behind this. */}
          <ConfirmAction
            onConfirm={() => onDelete(view)}
            copy={confirmCopy}
            errorText={confirmCopy.defaultError}
            cancelText={confirmCopy.cancel}
            tone="destructive"
            title={copy.manageViews.deleteTitle}
            entityName={view.name}
            description={copy.manageViews.deleteBody}
            confirmText={copy.manageViews.deleteConfirm}
          >
            {(request, { pending }) => (
              <Button
                variant="text"
                size="sm"
                color="danger"
                disabled={pending}
                onClick={request}
                dataTestId={`${testIdPrefix}-manage-delete-${view.id}`}
              >
                {copy.manageViews.deleteConfirm}
              </Button>
            )}
          </ConfirmAction>
        </Stack>
      )}
    </Stack>
  );
}

/**
 * The native "Gerenciar visões" dialog (FUT-7936): every view the user can
 * see with its flags, and owner-only edit and delete; someone else's shared
 * view is listed read-only. The header's close button and the device's back
 * button both call `onClose`.
 */
export function ManageViewsDialog({
  open,
  onClose,
  views,
  onEdit,
  onDelete,
  testIdPrefix = "views",
  confirmCopy,
}: ManageViewsDialogProps): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={copy.manageViews.title}
      size="md"
      showCloseButton
      dataTestId={`${testIdPrefix}-manage-dialog`}
    >
      <DialogContent>
        <Stack gap={1.5} testID={`${testIdPrefix}-manage-list`}>
          {views.length === 0 ? (
            <Text variant="body">{copy.manageViews.empty}</Text>
          ) : (
            views.map((view) => (
              <ManageViewRow
                key={view.id}
                confirmCopy={confirmCopy}
                view={view}
                onEdit={onEdit}
                onDelete={onDelete}
                testIdPrefix={testIdPrefix}
              />
            ))
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}

(ManageViewsDialog as InlineLevel).inlineLevel = false;
