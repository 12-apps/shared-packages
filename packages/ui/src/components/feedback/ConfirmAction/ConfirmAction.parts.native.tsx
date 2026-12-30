import type { ReactNode } from 'react';
import * as React from 'react';

import { typedMatches } from './ConfirmAction.match';
import type { ConfirmOptions, UseConfirmActionResult } from './ConfirmAction.types';
import type { ConfirmActionCopy } from '../../../copy';
import { Alert } from '../../data-display/Alert/Alert.native';
import { Button } from '../../form/Button/Button.native';
import { Input } from '../../form/Input/Input.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Text } from '../../typography/Text/Text.native';
import { Dialog, DialogActions, DialogContent, DialogHeader } from '../Dialog/Dialog.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { renderTextRuns } from '../../../platform/text-children';
import { ownWords } from '../../../platform/words-around';

export { typedMatches } from './ConfirmAction.match';

const DEFAULT_TEST_ID = 'confirm-action';

export interface ConfirmActionDialogProps extends ConfirmOptions {
  /** The fallback body when no entity is named. REQUIRED — no default copy. */
  copy: ConfirmActionCopy;
  state: UseConfirmActionResult;
}

/** The body: the row being acted on, then what happens to it (the web's `confirmBody`). */
function ConfirmBody({ description, copy, entityName, dataTestId }: { description: ReactNode; copy: ConfirmActionCopy; entityName?: string; dataTestId: string }) {
  const said = description ?? (entityName ? null : copy.irreversible);
  return ownWords(
    <Stack gap={0.5} testID={`${dataTestId}-description`}>
      {entityName ? (
        <Text weight="semibold" color="neutral">
          {entityName}
        </Text>
      ) : null}
      {renderTextRuns(said, (run, key) => (
        <Text key={key} color="neutral">
          {run}
        </Text>
      ))}
    </Stack>
  );
}

/**
 * The native confirmation: the native `Dialog` with the web's parts and test
 * ids — the question, the body naming the row, the failure the last attempt
 * produced (the dialog stays open), the optional type-to-confirm field, and
 * Cancel beside the verb (`initialFocus` has no keyboard focus to move here).
 * The state machine is the web's own
 * (`useConfirmAction`): the action runs only from the confirm button, a second
 * confirm mid-flight is dropped, and a cancel mid-flight does nothing.
 */
export function ConfirmActionDialog({
  state,
  title,
  description,
  entityName,
  confirmText,
  cancelText,
  typeToConfirm,
  typeToConfirmLabel,
  tone = 'destructive',
  dataTestId = DEFAULT_TEST_ID,
  copy,
}: ConfirmActionDialogProps): React.ReactElement {
  const [typed, setTyped] = React.useState('');
  React.useEffect(() => {
    if (state.open) setTyped('');
  }, [state.open]);
  const gateUnmet = typeToConfirm !== undefined && !typedMatches(typed, typeToConfirm);
  const cancel = (
    <Button key="cancel" variant="outline" color="neutral" disabled={state.pending} onClick={state.cancel} dataTestId={`${dataTestId}-cancel-button`}>
      {cancelText ?? copy.cancel}
    </Button>
  );
  const confirm = (
    <Button
      key="confirm"
      variant="solid"
      color={tone === 'destructive' ? 'danger' : 'primary'}
      loading={state.pending}
      disabled={gateUnmet}
      onClick={state.confirm}
      dataTestId={`${dataTestId}-confirm-button`}
    >
      {confirmText}
    </Button>
  );
  return (
    <Dialog open={state.open} onClose={state.cancel} persistent={state.pending} dataTestId={dataTestId}>
      <DialogHeader title={title} showCloseButton={false} testID={`${dataTestId}-title`} />
      <DialogContent>
        <ConfirmBody description={description} copy={copy} entityName={entityName} dataTestId={dataTestId} />
        {state.error ? (
          <Alert variant="danger" description={state.error} dataTestId={`${dataTestId}-error`} />
        ) : null}
        {typeToConfirm === undefined ? null : (
          <Input
            label={typeToConfirmLabel ?? copy.typeToConfirm(typeToConfirm)}
            value={typed}
            onChangeText={setTyped}
            disabled={state.pending}
            autoCapitalize="none"
            autoCorrect={false}
            testID={`${dataTestId}-type-to-confirm`}
          />
        )}
      </DialogContent>
      <DialogActions alignment="right" testID={`${dataTestId}-actions`}>
        {cancel}
        {confirm}
      </DialogActions>
    </Dialog>
  );
}

(ConfirmActionDialog as InlineLevel).inlineLevel = true;
