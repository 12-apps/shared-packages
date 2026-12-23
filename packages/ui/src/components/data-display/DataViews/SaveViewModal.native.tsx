import * as React from "react";
import { Pressable } from "react-native";

import { Dialog, DialogContent } from "../../feedback/Dialog/index.native";
import { Button } from "../../form/Button/index.native";
import { Input } from "../../form/Input/index.native";
import { Switch } from "../../form/Switch/index.native";
import { Icon } from "../../../icons/Icon.native";
import GroupOutlined from "../../../icons/glyphs/GroupOutlined";
import PushPinOutlined from "../../../icons/glyphs/PushPinOutlined";
import StarOutlineRounded from "../../../icons/glyphs/StarOutlineRounded";
import { Box } from "../../layout/Box/index.native";
import { Stack } from "../../layout/Stack/index.native";
import { Text } from "../../typography/Text/index.native";
import type { InlineLevel } from "../../../platform/inline-level";

import { useDataViewsCopy } from "./data-views-copy-context";
import { describeViewState } from "./data-views-preview";
import type { DataViewColumn, DataViewState, FilterFieldConfig, SavedViewSummary } from "./data-views-types";
import { useSaveViewForm } from "./save-view-form";
import type { SaveViewPayload } from "./save-view-payload";
import { PreviewBox } from "./save-view-preview.native";

export interface SaveViewModalProps<T extends Record<string, unknown>> {
  open: boolean;
  onClose: () => void;
  /** The state being saved (drives the preview). */
  currentState: DataViewState;
  fields: FilterFieldConfig<T>[];
  columns: DataViewColumn<T>[];
  /** When set, the modal edits this view (seeds the form and says "Salvar alterações"). */
  editing?: SavedViewSummary | null;
  onSave: (payload: SaveViewPayload) => Promise<void> | void;
  testIdPrefix?: string;
}

type Glyph = typeof GroupOutlined;

/**
 * One flag: what it is, and what it DOES. The whole row toggles the switch,
 * as the web's `<label>` does, so the sentence is a target too.
 */
function FlagRow({
  glyph,
  title,
  description,
  checked,
  onChange,
  testId,
}: {
  glyph: Glyph;
  title: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  testId: string;
}): React.JSX.Element {
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      // The switch is the one control a screen reader lands on; the row is a
      // bigger target for a finger only.
      accessible={false}
      testID={`${testId}-row`}
    >
      <Box direction="row" align="start" gap={1.5} p={1} radius="sm">
        <Box mt={0.25}>
          <Icon glyph={glyph} size="sm" color="neutral" />
        </Box>
        <Box flex={1} minWidth={0}>
          <Text variant="body" size="sm">
            {title}
          </Text>
          <Text variant="caption" color="secondary" fade={false}>
            {description}
          </Text>
        </Box>
        <Switch
          size="sm"
          checked={checked}
          onChange={(_event, value) => onChange(value)}
          accessibilityLabel={title}
          dataTestId={testId}
        />
      </Box>
    </Pressable>
  );
}

/** The pin, share and default flags, each explained. */
function FlagsSwitches({
  form,
  testIdPrefix,
}: {
  form: ReturnType<typeof useSaveViewForm>;
  testIdPrefix: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Stack>
      <FlagRow
        glyph={PushPinOutlined}
        title={copy.saveView.pinnedTitle}
        description={copy.saveView.pinnedDescription}
        checked={form.pinned}
        onChange={form.setPinned}
        testId={`${testIdPrefix}-save-pinned`}
      />
      <FlagRow
        glyph={GroupOutlined}
        title={copy.saveView.sharedTitle}
        description={copy.saveView.sharedDescription}
        checked={form.shared}
        onChange={form.setShared}
        testId={`${testIdPrefix}-save-shared`}
      />
      <FlagRow
        glyph={StarOutlineRounded}
        title={copy.saveView.setDefaultTitle}
        description={copy.saveView.setDefaultDescription}
        checked={form.isDefault}
        onChange={form.setIsDefault}
        testId={`${testIdPrefix}-save-default`}
      />
    </Stack>
  );
}

/**
 * The native "Salvar visão" modal (FUT-7936): a name and description, the
 * pin, share and default flags, and a preview of the filters, hidden columns
 * and sort the view will keep. Used for create and edit. The form's state and
 * submit are the web's own (`save-view-form.ts`). The header's close button
 * and the device's back button both call `onClose`.
 */
export function SaveViewModal<T extends Record<string, unknown>>({
  open,
  onClose,
  currentState,
  fields,
  columns,
  editing,
  onSave,
  testIdPrefix = "view",
}: SaveViewModalProps<T>): React.JSX.Element {
  const copy = useDataViewsCopy();
  const form = useSaveViewForm(editing, onSave);
  const preview = describeViewState(currentState, fields, columns);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? copy.saveView.titleEditing : copy.saveView.titleCreating}
      size="sm"
      showCloseButton
      dataTestId={`${testIdPrefix}-save-modal`}
    >
      <DialogContent>
        <Stack gap={2} testID={`${testIdPrefix}-save-form`}>
          <Input
            size="sm"
            fullWidth
            label={copy.saveView.nameLabel}
            placeholder={copy.saveView.namePlaceholder}
            value={form.name}
            onChangeText={form.setName}
            dataTestId={`${testIdPrefix}-save-name`}
          />
          <Input
            size="sm"
            fullWidth
            label={copy.saveView.descriptionLabel}
            placeholder={copy.saveView.descriptionPlaceholder}
            value={form.description}
            onChangeText={form.setDescription}
            dataTestId={`${testIdPrefix}-save-description`}
          />

          <FlagsSwitches form={form} testIdPrefix={testIdPrefix} />

          <PreviewBox preview={preview} testIdPrefix={testIdPrefix} />

          {form.error && (
            <Text variant="caption" color="danger" fade={false} testID={`${testIdPrefix}-save-error`}>
              {form.error}
            </Text>
          )}

          {/* Cancel first, primary last, as on the web. */}
          <Stack direction="row" gap={1.5} justify="end" wrap>
            <Button variant="text" color="neutral" onClick={onClose} dataTestId={`${testIdPrefix}-save-cancel`}>
              {copy.saveView.cancel}
            </Button>
            <Button onClick={() => void form.submit()} disabled={!form.canSave} dataTestId={`${testIdPrefix}-save-submit`}>
              {editing ? copy.saveView.submitEditing : copy.saveView.submitCreating}
            </Button>
          </Stack>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}

(SaveViewModal as InlineLevel).inlineLevel = false;
