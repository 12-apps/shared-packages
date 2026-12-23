"use client";

import { useMemo } from "react";

import type { ConfirmActionCopy } from "../../../copy";
import { useDataViewsCopy } from "./data-views-copy-context";
import { createConfirmButton } from "../../feedback/ConfirmAction";
import { Dialog, DialogContent } from "../../feedback/Dialog";
import { Button } from "../../form/Button";
import { Box } from "../../../mui/Box";
import { Stack } from "../../../mui/Stack";
import { Text } from "../../typography/Text";

import type { SavedViewSummary } from "./data-views-types";
import { viewTags } from "./manage-views-tags";

interface ManageViewsDialogProps {
  /** The confirm dialog's words. REQUIRED — this package ships no default copy. */
  confirmCopy: ConfirmActionCopy;
  open: boolean;
  onClose: () => void;
  views: SavedViewSummary[];
  onEdit: (view: SavedViewSummary) => void;
  onDelete: (view: SavedViewSummary) => void;
  testIdPrefix?: string;
}

/**
 * "Gerenciar visões" dialog (FUT-89): lists every view the user can see with its
 * flags, and owner-only edit/delete. Non-owned shared views are listed read-only.
 */
/** One saved view: its name/description/tags, and the owner-only actions. */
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
  const ConfirmButton = useMemo(
    () => createConfirmButton(confirmCopy, confirmCopy.defaultError),
    [confirmCopy],
  );
  const copy = useDataViewsCopy();
  const tags = viewTags(view, copy.manageViews);
  return (
    <Stack
      direction="row"
      spacing={1}
      sx={{ alignItems: "center", justifyContent: "space-between" }}
      data-testid={`${testIdPrefix}-manage-row-${view.id}`}
    >
      <Box sx={{ minWidth: 0 }}>
        <Text variant="body" size="sm" as="span" weight="semibold">
          {view.name}
        </Text>
        {view.description && (
          <Text variant="caption" as="p" color="secondary">
            {view.description}
          </Text>
        )}
        {tags.length > 0 && (
          <Text variant="caption" as="p" color="secondary">
            {tags.join(" · ")}
          </Text>
        )}
      </Box>
      {view.isOwner && (
        <Stack direction="row" spacing={1} sx={{ flex: "0 0 auto" }}>
          <Button
            variant="text"
            size="sm"
            onClick={() => onEdit(view)}
            dataTestId={`${testIdPrefix}-manage-edit-${view.id}`}
          >
            {copy.manageViews.edit}
          </Button>
          {/* Confirm-gated (FUT-546): a saved view is a filter set somebody
              built by hand, and there is no undo behind this. */}
          <ConfirmButton
            variant="text"
            size="sm"
            color="danger"
            onClick={() => onDelete(view)}
            confirm={{
              title: copy.manageViews.deleteTitle,
              entityName: view.name,
              description:
                copy.manageViews.deleteBody,
              confirmText: copy.manageViews.deleteConfirm,
            }}
            dataTestId={`${testIdPrefix}-manage-delete-${view.id}`}
          >
            {copy.manageViews.deleteConfirm}
          </ConfirmButton>
        </Stack>
      )}
    </Stack>
  );
}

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
        <Stack spacing={1.5} data-testid={`${testIdPrefix}-manage-list`}>
          {views.length === 0 ? (
            <Text variant="body" as="p">
              {copy.manageViews.empty}
            </Text>
          ) : (
            views.map((view) => (
              <ManageViewRow confirmCopy={confirmCopy}
                key={view.id}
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
