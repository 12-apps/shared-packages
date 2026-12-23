import * as React from 'react';

import {
  deriveUploadState,
  failureText,
  useFileValidator,
  useUploadSelection,
  type DerivedUploadState,
  type UploadLifetime,
} from './UploadButton.selection';
import type { PickedFile, UploadButtonProps } from './UploadButton.types.native';
import { EN_US_UPLOAD_BUTTON_COPY } from '../../../en-US.form';

/**
 * An upload that ends with its button: the timers it left running are
 * cancelled, and no further file of the selection is started.
 */
function useUploadLifetime(): UploadLifetime {
  const live = React.useRef(true);
  const cancels = React.useRef<Array<() => void>>([]);
  const cancelAll = React.useCallback(() => {
    for (const cancel of cancels.current.splice(0)) cancel();
  }, []);
  const holdWhileMounted = React.useCallback(() => {
    live.current = true;
    return () => {
      live.current = false;
      cancelAll();
    };
  }, [cancelAll]);
  // Both effects are needed. The insertion one ends it in the very commit that removes the button, but React
  // Native's renderer skips that cleanup when a Suspense boundary was hiding the button; the passive one still
  // runs then. Not a layout one: hiding alone would run its cleanup, and drop the files still to send.
  React.useInsertionEffect(holdWhileMounted, [holdWhileMounted]);
  React.useEffect(holdWhileMounted, [holdWhileMounted]);
  return React.useMemo(
    () => ({
      isLive: () => live.current,
      begin: cancelAll,
      track: (cancel) => {
        if (live.current) cancels.current.push(cancel);
        else cancel();
      },
    }),
    [cancelAll],
  );
}

interface PickPress {
  pickFiles: UploadButtonProps['pickFiles'];
  request: Parameters<UploadButtonProps['pickFiles']>[0];
  disabled: boolean;
  isUploading: boolean;
  isLive: () => boolean;
  onFiles: (files: PickedFile[]) => void;
  onError: (error: string) => void;
  uploadFailed: string;
}

/**
 * One press, one picker. The answer is read with the props of the moment it
 * arrives, and dropped when the button is gone or was disabled meanwhile.
 */
function usePickPress(press: PickPress): () => void {
  const latest = React.useRef(press);
  React.useLayoutEffect(() => {
    latest.current = press;
  });
  const opening = React.useRef(false);

  return React.useCallback(() => {
    const { pickFiles, request, disabled, isUploading, uploadFailed } = latest.current;
    if (opening.current || disabled || isUploading) return;
    // Untyped callers only: `pickFiles` is required. Said on screen, never a dead button.
    if (typeof pickFiles !== 'function') {
      latest.current.onError(uploadFailed);
      return;
    }
    opening.current = true;
    /** The picker closed; whether its answer still has a button to go to. */
    const settle = (): boolean => {
      opening.current = false;
      return latest.current.isLive() && !latest.current.disabled;
    };
    // Called in the press itself, so a browser's picker opens in the person's gesture.
    void new Promise<Awaited<ReturnType<typeof pickFiles>>>((resolve) => resolve(pickFiles(request))).then(
      (files) => {
        if (settle()) latest.current.onFiles([...(files ?? [])]);
      },
      (reason: unknown) => {
        if (settle()) latest.current.onError(failureText(reason, latest.current.uploadFailed));
      },
    );
  }, []);
}

/** The native button's whole behaviour; the web's is `useUploadButton`. */
export function usePickerUpload(props: UploadButtonProps): { derived: DerivedUploadState; open: () => void } {
  const { copy, disabled = false, multiple = false, uploading = false, progress = 0 } = props;
  const inputId = `upload-button-${React.useId().replace(/:/g, '')}`;
  const uploadFailed = copy.uploadFailed ?? EN_US_UPLOAD_BUTTON_COPY.uploadFailed;
  const lifetime = useUploadLifetime();
  const validateFile = useFileValidator(
    props.maxSizeMB,
    props.validate,
    copy.fileTooLarge ?? EN_US_UPLOAD_BUTTON_COPY.fileTooLarge,
  );
  const { state, setError, handleFiles } = useUploadSelection<PickedFile>({
    onSelect: props.onSelect,
    multiple,
    onSelectMany: props.onSelectMany,
    onUpload: props.onUpload,
    externalUploading: uploading,
    validateFile,
    uploadFailed,
    lifetime,
  });
  const derived = deriveUploadState({
    state,
    inputId,
    externalUploading: uploading,
    externalProgress: progress,
    errorText: props.errorText,
    helperText: props.helperText,
  });
  const open = usePickPress({
    pickFiles: props.pickFiles,
    request: { accept: props.accept, multiple, capture: props.capture },
    disabled,
    isUploading: derived.isUploading,
    isLive: lifetime.isLive,
    onFiles: handleFiles,
    onError: setError,
    uploadFailed,
  });
  return { derived, open };
}
