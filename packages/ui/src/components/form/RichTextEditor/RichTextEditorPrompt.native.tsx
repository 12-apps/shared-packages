import * as React from 'react';

import { Dialog, DialogContent } from '../../feedback/Dialog/index.native';
import { Stack } from '../../layout/Stack/index.native';
import { Button } from '../Button/index.native';
import { Input } from '../Input/index.native';

export interface RichTextEditorPromptProps {
  /** The question, the web's `window.prompt` message: shown as the dialog's title. */
  title: string | null;
  /** What the field starts with: `https://` for a link, empty for an image. */
  initial: string;
  confirmLabel: string;
  cancelLabel: string;
  /** Called with the answer; an empty answer is a cancel, as on the web. */
  onSubmit: (answer: string) => void;
  onCancel: () => void;
}

/**
 * The web's `window.prompt` for a link or an image address, which a device has
 * no equivalent of: a dialog with one field, Cancel and OK. Open while `title`
 * is set; the device's back button cancels it, as the dialog's close does.
 */
export function RichTextEditorPrompt({ title, initial, confirmLabel, cancelLabel, onSubmit, onCancel }: RichTextEditorPromptProps): React.JSX.Element {
  const [answer, setAnswer] = React.useState(initial);
  // Every opening starts from its own initial text, never the last answer.
  React.useEffect(() => {
    if (title !== null) setAnswer(initial);
  }, [title, initial]);
  const submit = () => (answer.trim() ? onSubmit(answer.trim()) : onCancel());
  return (
    <Dialog open={title !== null} onClose={onCancel} title={title ?? ''} size="sm" showCloseButton dataTestId="editor-prompt">
      <DialogContent>
        <Stack gap={2}>
          <Input
            size="sm"
            fullWidth
            autoFocus
            label={title ?? ''}
            value={answer}
            onChangeText={setAnswer}
            onSubmitEditing={submit}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            dataTestId="editor-prompt-input"
          />
          {/* Cancel first, the answer last, as on the web. */}
          <Stack direction="row" gap={1.5} justify="end" wrap>
            <Button variant="text" color="neutral" onClick={onCancel} dataTestId="editor-prompt-cancel">
              {cancelLabel}
            </Button>
            <Button onClick={submit} dataTestId="editor-prompt-confirm">
              {confirmLabel}
            </Button>
          </Stack>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
