import { useId } from 'react';
import type React from 'react';

import type { UploadButtonProps, UploadButtonState } from './UploadButton.types';
import {
  deriveUploadState,
  useFileValidator,
  useUploadSelection,
  type DerivedUploadState,
} from './UploadButton.selection';
import { EN_US_UPLOAD_BUTTON_COPY } from '../../../en-US.form';
import { useFilePicker } from '../FilePicker';

/** The props {@link useUploadButton} reads — the component's own props. */
type UploadButtonHookProps = UploadButtonProps;

/** Drag-and-drop wiring for the dropzone variant. */
export interface DragHandlers {
  onDragEnter: (event: React.DragEvent) => void;
  onDragLeave: (event: React.DragEvent) => void;
  onDragOver: (event: React.DragEvent) => void;
  onDrop: (event: React.DragEvent) => void;
}

const swallow = (event: React.DragEvent): void => {
  event.preventDefault();
  event.stopPropagation();
};

function useDragHandlers(
  disabled: boolean,
  setDragOver: (isDragOver: boolean) => void,
  handleFiles: (files: globalThis.File[]) => void,
): DragHandlers {
  return {
    onDragEnter: (event) => {
      swallow(event);
      if (!disabled) setDragOver(true);
    },
    onDragLeave: (event) => {
      swallow(event);
      setDragOver(false);
    },
    onDragOver: swallow,
    onDrop: (event) => {
      swallow(event);
      setDragOver(false);
      if (!disabled) handleFiles(Array.from(event.dataTransfer.files));
    },
  };
}

/** Everything the component needs, assembled from its props in one call. */
interface UploadButtonKit {
  inputRef: React.RefObject<HTMLInputElement | null>;
  inputId: string;
  state: UploadButtonState;
  drag: DragHandlers;
  derived: DerivedUploadState;
  openPicker: () => void;
  handleFiles: (files: globalThis.File[]) => void;
}

/**
 * The component's whole behaviour in one hook, so the render body stays a thin
 * piece of wiring rather than a place where rules accumulate.
 */
export function useUploadButton(props: UploadButtonHookProps): UploadButtonKit {
  const {
    onSelect,
    multiple = false,
    onSelectMany,
    onUpload,
    uploading: externalUploading = false,
    progress: externalProgress = 0,
    maxSizeMB,
    validate,
    helperText,
    errorText,
    disabled = false,
    copy,
  } = props;

  const { inputRef, open: openPicker } = useFilePicker();
  const inputId = `upload-button-${useId()}`;
  // The two errors the control raises itself: the host's pack, else English.
  const fileTooLarge = copy.fileTooLarge ?? EN_US_UPLOAD_BUTTON_COPY.fileTooLarge;
  const uploadFailed = copy.uploadFailed ?? EN_US_UPLOAD_BUTTON_COPY.uploadFailed;
  const validateFile = useFileValidator(maxSizeMB, validate, fileTooLarge);
  const { state, setDragOver, handleFiles } = useUploadSelection({
    onSelect,
    multiple,
    onSelectMany,
    onUpload,
    externalUploading,
    validateFile,
    uploadFailed,
  });
  const drag = useDragHandlers(disabled, setDragOver, handleFiles);
  const derived = deriveUploadState({
    state,
    inputId,
    externalUploading,
    externalProgress,
    errorText,
    helperText,
  });

  return { inputRef, inputId, state, drag, derived, openPicker, handleFiles };
}
