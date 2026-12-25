# FilePicker

## Purpose

The file input with no look. `UploadButton` draws a button or a dropzone over
the same input; a screen whose own control picks a file (a tile, a menu item)
draws that control itself and opens the picker from its press.

```tsx
import { FilePicker, useFilePicker } from '@12-apps/ui/form/FilePicker';

const { inputRef, open } = useFilePicker();
<>
  <FilePicker ref={inputRef} accept="video/*" onFiles={([file]) => file && send(file)} />
  <RowButton aria-label="Add a video" onClick={open}>…</RowButton>
</>
```

## Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `onFiles` | `(files: File[]) => void` | — | the pick, in the browser's order |
| `accept` | `string` | — | the input's `accept` |
| `capture` | `'user' \| 'environment'` | — | mobile camera hint |
| `multiple` | `boolean` | `false` | |
| `disabled` | `boolean` | `false` | |
| `id` | `string` | — | |
| `data-testid` | `string` | — | |

`ref` is the `<input>`. `useFilePicker()` returns `{ inputRef, open }`.

## Behaviour

- The input's value is cleared after each pick, so the same file picked twice
  in a row fires twice.
- `open()` calls `input.click()`: run it inside the press that asked for it, or
  the browser refuses the dialog.
- The input is `display: none` and `aria-hidden`: it is not a tab stop. The
  control that opens it carries the accessible name.

## Native

None. On a device, use the native `UploadButton` with `multiple` and `onSelectMany`: it opens the host's own picker through `pickFiles`, and this folder and drop surface has no counterpart there.
