import React, { useCallback, useRef } from 'react';

import type { FilePickerProps } from './FilePicker.types';

/**
 * The file input with no look: a hidden `<input type="file">` and nothing else.
 *
 * `UploadButton` draws its own face over it; a screen with its own face (a
 * tile, a menu item) opens the same input from its press with `useFilePicker`.
 * One implementation, so the same file picked twice still fires, and a picker
 * opened from a press is always inside the user's gesture.
 */
const FilePicker = React.forwardRef<HTMLInputElement, FilePickerProps>(
  ({ onFiles, accept, capture, multiple = false, disabled = false, id, 'data-testid': dataTestId }, ref) => {
    const handleChange = useCallback(
      (event: React.ChangeEvent<HTMLInputElement>) => {
        onFiles(Array.from(event.target.files ?? []));
        // Let the same file be picked twice in a row: the input would hold the
        // old value and fire no change event for it.
        event.target.value = '';
      },
      [onFiles],
    );

    return (
      <input
        ref={ref}
        id={id}
        type="file"
        accept={accept}
        multiple={multiple}
        capture={capture}
        onChange={handleChange}
        style={{ display: 'none' }}
        disabled={disabled}
        aria-hidden="true"
        data-testid={dataTestId}
      />
    );
  },
);

FilePicker.displayName = 'FilePicker';

/**
 * The ref to hand `FilePicker` and the call that opens it. `open` must run
 * inside the press that asked for it: a browser refuses a picker opened later.
 */
function useFilePicker(): { inputRef: React.RefObject<HTMLInputElement | null>; open: () => void } {
  const inputRef = useRef<HTMLInputElement>(null);
  const open = useCallback(() => {
    inputRef.current?.click();
  }, []);
  return { inputRef, open };
}

export { FilePicker, useFilePicker };
