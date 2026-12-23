import { useCallback, useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { UploadButtonState } from './UploadButton.base';

/**
 * WHAT A SELECTION MEANS, for both renderers: validation, the callbacks, the
 * optional upload with its creeping bar, and what the render shows of it. No
 * MUI, no react-native and no DOM file here.
 */

/** Percent the simulated progress creeps to while waiting on `onUpload`. */
const SIMULATED_PROGRESS_CEILING = 90;
const SIMULATED_PROGRESS_STEP = 10;
const SIMULATED_PROGRESS_INTERVAL_MS = 100;
const PROGRESS_RESET_DELAY_MS = 1000;
const BYTES_PER_MB = 1024 * 1024;

const INITIAL_STATE: UploadButtonState = {
  isDragOver: false,
  isUploading: false,
  uploadProgress: 0,
  error: null,
};

/** Narrowed `setState` for the pieces below. */
type SetState = Dispatch<SetStateAction<UploadButtonState>>;

/** All this file needs to know of a file; a device may not know its size. */
interface SizedFile {
  size?: number;
}

/** What a renderer that ends an upload with its button hands over. */
export interface UploadLifetime {
  /** False once the button is gone: no further file is started. */
  isLive: () => boolean;
  /** An upload starts: whatever the one before it left running is cancelled. */
  begin: () => void;
  /** Something this upload left running, to cancel with the button. */
  track: (cancel: () => void) => void;
}

/** What a failure says: its own message, else the pack's. */
export const failureText = (reason: unknown, fallback: string): string =>
  reason instanceof Error ? reason.message : fallback;

/** The size/custom validation applied to every file, in both modes. An unknown size cannot be judged here: `validate` sees it. */
export function useFileValidator<F extends SizedFile>(
  maxSizeMB: number | undefined,
  validate: ((file: F) => string | null) | undefined,
  fileTooLarge: (maxSizeMB: number) => string,
): (file: F) => string | null {
  return useCallback(
    (file: F): string | null => {
      if (maxSizeMB && file.size !== undefined && file.size > maxSizeMB * BYTES_PER_MB) {
        return fileTooLarge(maxSizeMB);
      }
      return validate ? validate(file) : null;
    },
    [maxSizeMB, validate, fileTooLarge],
  );
}

/**
 * The built-in upload path, reachable from BOTH selection modes.
 *
 * Kept apart from selection because it is the only asynchronous part: left
 * inline it was single-file only, which made `onUpload` a silent no-op for a
 * multi-file caller — the worst kind of contract, since nothing fails.
 */
function useUploadRunner<F>(
  onUpload: ((file: F) => Promise<void>) | undefined,
  externalUploading: boolean,
  setState: SetState,
  uploadFailed: string,
  lifetime: UploadLifetime | undefined,
): (file: F) => Promise<void> {
  return useCallback(
    async (file: F) => {
      if (!onUpload || externalUploading) return;
      lifetime?.begin();
      let timer: ReturnType<typeof globalThis.setInterval> | undefined;
      try {
        setState((prev) => ({ ...prev, isUploading: true, uploadProgress: 0 }));
        // The real percentage is unknowable through a bare promise, so the bar
        // creeps to a ceiling and only completes when the promise does.
        timer = globalThis.setInterval(() => {
          setState((prev) => {
            if (prev.uploadProgress >= SIMULATED_PROGRESS_CEILING) {
              globalThis.clearInterval(timer);
              return prev;
            }
            return { ...prev, uploadProgress: prev.uploadProgress + SIMULATED_PROGRESS_STEP };
          });
        }, SIMULATED_PROGRESS_INTERVAL_MS);
        lifetime?.track(() => globalThis.clearInterval(timer));

        await onUpload(file);

        setState((prev) => ({ ...prev, isUploading: false, uploadProgress: 100 }));
        const reset = globalThis.setTimeout(() => {
          setState((prev) => ({ ...prev, uploadProgress: 0 }));
        }, PROGRESS_RESET_DELAY_MS);
        lifetime?.track(() => globalThis.clearTimeout(reset));
      } catch (error) {
        setState((prev) => ({
          ...prev,
          isUploading: false,
          uploadProgress: 0,
          error: failureText(error, uploadFailed),
        }));
      } finally {
        // Also when the upload fails: left running, it would creep into the next file's bar.
        globalThis.clearInterval(timer);
      }
    },
    [onUpload, externalUploading, setState, uploadFailed, lifetime],
  );
}

/**
 * What {@link useUploadSelection} hands back. Module-private: the published
 * surface is {@link useUploadButton}, not the shape of its internals.
 */
interface UploadSelection<F> {
  state: UploadButtonState;
  setDragOver: (isDragOver: boolean) => void;
  /** Report a failure of the host's own picker, where the picker is the host's. */
  setError: (error: string) => void;
  /** Route a picked/dropped selection through validation and the callbacks. */
  handleFiles: (files: F[]) => void;
}

interface UploadSelectionOptions<F> {
  onSelect: (file: F) => void;
  multiple: boolean;
  onSelectMany?: (files: F[]) => void;
  onUpload?: (file: F) => Promise<void>;
  externalUploading: boolean;
  validateFile: (file: F) => string | null;
  uploadFailed: string;
  /** Left out, an upload outlives its button, as it always has on the web. */
  lifetime?: UploadLifetime;
}

/**
 * Selection, validation and the optional built-in upload.
 *
 * The rendering layer only reads `state` and calls `handleFiles`; every rule
 * about what a selection means lives here.
 */
export function useUploadSelection<F>({
  onSelect,
  multiple,
  onSelectMany,
  onUpload,
  externalUploading,
  validateFile,
  uploadFailed,
  lifetime,
}: UploadSelectionOptions<F>): UploadSelection<F> {
  const [state, setState] = useState<UploadButtonState>(INITIAL_STATE);
  const runUpload = useUploadRunner(onUpload, externalUploading, setState, uploadFailed, lifetime);

  const selectOne = useCallback(
    (file: F) => {
      const error = validateFile(file);
      setState((prev) => ({ ...prev, error }));
      if (error) return;
      onSelect(file);
      void runUpload(file);
    },
    [onSelect, runUpload, validateFile],
  );

  /**
   * Multi-file mode is deliberately forgiving: the valid files are handed over
   * and the first rejection is reported alongside them, so dropping a folder
   * that also contains a PDF imports the rest instead of refusing the lot.
   */
  const selectMany = useCallback(
    (files: F[], accept: (files: F[]) => void) => {
      const accepted: F[] = [];
      let rejection: string | null = null;
      for (const file of files) {
        const error = validateFile(file);
        if (error) rejection ??= error;
        else accepted.push(file);
      }
      setState((prev) => ({ ...prev, error: rejection }));
      if (accepted.length === 0) return;
      accept(accepted);
      // `onUpload` applies here too, one file after another, so the prop means
      // the same thing in both modes. Sequential because the progress bar is a
      // single indicator — overlapping uploads would report nonsense.
      void (async () => {
        for (const file of accepted) {
          if (lifetime && !lifetime.isLive()) return;
          await runUpload(file);
        }
      })();
    },
    [runUpload, validateFile, lifetime],
  );

  const handleFiles = useCallback(
    (files: F[]) => {
      if (files.length === 0) return;
      if (multiple && onSelectMany) selectMany(files, onSelectMany);
      else selectOne(files[0] as F);
    },
    [multiple, onSelectMany, selectMany, selectOne],
  );

  const setDragOver = useCallback((isDragOver: boolean) => {
    setState((prev) => ({ ...prev, isDragOver }));
  }, []);

  const setError = useCallback((error: string) => {
    setState((prev) => ({ ...prev, error }));
  }, []);

  return useMemo(
    () => ({ state, setDragOver, setError, handleFiles }),
    [state, setDragOver, setError, handleFiles],
  );
}

/** The values the render derives from props + internal state. */
export interface DerivedUploadState {
  isUploading: boolean;
  progress: number;
  error: string | null;
  helperId?: string;
  errorId?: string;
  describedBy?: string;
}

/**
 * Fold props and internal state into what the render actually shows. External
 * state wins whenever the caller drives it.
 */
export function deriveUploadState({
  state,
  inputId,
  externalUploading,
  externalProgress,
  errorText,
  helperText,
}: {
  state: UploadButtonState;
  inputId: string;
  externalUploading: boolean;
  externalProgress: number;
  errorText?: string;
  helperText?: string;
}): DerivedUploadState {
  const error = errorText || state.error;
  const helperId = helperText ? `${inputId}-helper` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  return {
    isUploading: externalUploading || state.isUploading,
    progress: externalUploading ? externalProgress : state.uploadProgress,
    error,
    helperId,
    errorId,
    describedBy: [helperId, errorId].filter(Boolean).join(' ') || undefined,
  };
}
