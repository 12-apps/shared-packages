import * as React from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { UPLOAD_FEEDBACK } from './UploadButton.metrics';
import type { DerivedUploadState } from './UploadButton.selection';
import type { UploadButtonCopy } from '../../../copy';
import { useAnnouncement } from '../../../platform/announce.native';
import { webAria } from '../../../platform/aria';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { roleWordOnPaint, wordOnPaint } from '../../../tokens/painted-ground';
import { Progress } from '../../data-display/Progress/Progress.native';
import { VISUALLY_HIDDEN_NATIVE_STYLE } from '../../utility/VisuallyHidden/VisuallyHidden.native';

interface UploadFeedbackProps {
  copy: UploadButtonCopy;
  derived: DerivedUploadState;
  helperText?: string;
}

/** The bar and its caption, the helper or error line, and the live region, as on the web. */
export function UploadFeedback({ copy, derived, helperText }: UploadFeedbackProps): React.JSX.Element {
  const theme = useUiTheme();
  const { isUploading, progress, error, helperId, errorId } = derived;
  const line = [muiTypeStyle(theme, 'caption'), { marginTop: theme.spacing(UPLOAD_FEEDBACK.textGapUnits) }];
  return (
    <>
      {isUploading && progress > 0 ? (
        <View style={{ marginTop: theme.spacing(UPLOAD_FEEDBACK.barGapUnits) }}>
          <Progress accessible size="sm" value={progress} aria-label={copy.uploading} />
          <RNText style={[line, { color: wordOnPaint(theme, theme.palette.text.primary, []) }]}>
            {copy.percentUploaded(Math.round(progress))}
          </RNText>
        </View>
      ) : null}
      {helperText && !error ? (
        <RNText nativeID={helperId} style={[line, { color: wordOnPaint(theme, theme.palette.text.secondary, []) }]}>
          {helperText}
        </RNText>
      ) : null}
      {error ? (
        <RNText nativeID={errorId} role="alert" style={[line, { color: roleWordOnPaint(theme, theme.palette.danger) }]}>
          {error}
        </RNText>
      ) : null}
      <UploadAnnouncer copy={copy} isUploading={isUploading} progress={progress} error={error} />
    </>
  );
}

/** iOS queues each announcement, so it hears the progress by quarters instead of every tick. */
const SPOKEN_STEP = 25;

/** The live region of a browser and of Android; iOS, which has none, is told outright. */
function UploadAnnouncer({
  copy,
  isUploading,
  progress,
  error,
}: {
  copy: UploadButtonCopy;
  isUploading: boolean;
  progress: number;
  error: string | null;
}): React.JSX.Element {
  const failure = error ? copy.errorAnnouncement(error) : '';
  useAnnouncement(isUploading ? copy.uploadInProgress(Math.floor(progress / SPOKEN_STEP) * SPOKEN_STEP) : '', 'polite');
  useAnnouncement(failure, 'assertive');
  return (
    <RNText aria-live="polite" {...webAria({ 'aria-atomic': 'true' })} style={[styles.announcer, VISUALLY_HIDDEN_NATIVE_STYLE]}>
      {isUploading ? copy.uploadInProgress(Math.round(progress)) : ''}
      {failure}
    </RNText>
  );
}

const styles = StyleSheet.create({
  /** Pinned, so the hidden text never lengthens the page it hides in. */
  announcer: { bottom: 0, left: 0 },
});
