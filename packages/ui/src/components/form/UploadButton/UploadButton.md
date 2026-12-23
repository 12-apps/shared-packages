# UploadButton Component

**Purpose:** Single-file selection (and optional upload) with variants for plain button, outlined, ghost, and a compact **dropzone** surface for drag-and-drop (still single file).

```ts
interface UploadButtonProps {
  variant?: 'default' | 'outline' | 'ghost' | 'dropzone';
  label?: string; // Button text
  accept?: string; // e.g. "image/*,.pdf"
  capture?: 'user' | 'environment'; // mobile camera hints
  disabled?: boolean;

  // Selection & upload
  onSelect: (file: File) => void;
  onUpload?: (file: File) => Promise<void>; // optional built-in upload
  uploading?: boolean; // external control of spinner/progress
  progress?: number; // 0–100 (if showing progress)

  // Constraints
  maxSizeMB?: number;
  validate?: (file: File) => string | null; // return error message to block

  // UI hooks
  helperText?: string;
  errorText?: string;
  icon?: React.ReactNode;
  className?: string;
}
```

**Features**

- Click to choose or drag-and-drop (dropzone variant).
- Optional built-in async `onUpload` with progress; or use external upload.
- Size/type validation with friendly error messaging.

**A11y**

- Use `<input type="file">` with `aria-describedby` for helper/error.
- In dropzone, announce drag enter/leave via `aria-live="polite"`.

**Stories / Tests**

- Default, Outline, Ghost, Dropzone; Accept filter; Max size error; Uploading + Progress; Keyboard focus.

## Native

React Native has no file dialog, so the native build takes one more prop, and it is required: `pickFiles`, the host's own picker. The callbacks then carry a `PickedFile` (`uri`, `name`, `type`, `size`) instead of a `File`.

```tsx
<UploadButton
  copy={copy}
  accept="image/*"
  pickFiles={async ({ accept, multiple, capture }) => {
    const picked = await openTheAppsPicker({ accept, multiple, capture });
    return picked?.map(({ uri, name, mimeType, size }) => ({ uri, name, type: mimeType, size }));
  }}
  onSelect={keepTheFile}
  onUpload={sendTheFile}
/>
```

- Nothing back (`null`, `undefined` or an empty list) is a cancel: nothing changes and no error is shown.
- A rejection, a refused permission for example, is shown under the button, which stays usable. An `Error`'s message is shown as it is, so give it words for the person.
- It must always settle: one picker opens at a time.
- A file with no `size` is not judged by `maxSizeMB`; `validate` still receives it.
- `accept` is only what the picker is asked for, as on the web: a wrong type it lets through is `validate`'s to refuse.
- Your own `icon` must bring its colour: React Native hands no text colour down to it, so a library `Icon` with no `color` is drawn in `text.primary`, black on the filled button.

What the native build leaves out is in [`NATIVE-NOTES.md`](./NATIVE-NOTES.md).
