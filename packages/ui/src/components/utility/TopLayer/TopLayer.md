# TopLayer

A full-screen layer above everything else on the screen: every `StackedModal`
panel, every held sheet and the menus they open. For a surface that must cover
the screen whatever opened it, such as a camera viewfinder opened from a sheet.
It draws no paper, no veil and no chrome: the caller's children fill it, as a
column, and paint their own background.

```tsx
import { TopLayer } from '@12-apps/ui/utility/TopLayer';

const closeRef = useRef<HTMLButtonElement>(null);

<TopLayer open={open} onClose={close} label={copy.title} initialFocusRef={closeRef} dataTestId="scanner">
  <Box flex={1} bg={pane.ground}>
    <Button ref={closeRef} onClick={close}>{copy.close}</Button>
    {/* the stream */}
  </Box>
</TopLayer>
```

## Props

| prop | type | default | |
|---|---|---|---|
| `open` | `boolean` | | Mounted while `true`. |
| `onClose` | `() => void` | | Escape (web) and Android's Back. |
| `label` | `string` | | The dialog's accessible name. |
| `initialFocusRef` | `RefObject<{ focus(): void }>` | | Takes the focus on open; else the layer does. |
| `closeOnEscape` | `boolean` | `true` | `false` leaves Escape and Back to the layer's controls. |
| `dataTestId` | `string` | | On the layer. |

## Web

Portalled to `document.body`, so no ancestor's `transform`, `filter` or
container query can clip it. `position: fixed; inset: 0`, at
`stackedOverlayZIndex(theme)` plus one `MODAL_STACK_Z_INDEX_STEP`. A
`role="dialog"` with `aria-modal`. Escape is caught at the window's capture
phase and consumed, so a host modal the caller sits inside does not also close.
With `closeOnEscape={false}` the key still stops at the layer: its own controls
hear it, nothing under it does.

It is drawn by an MUI `Modal` with no backdrop, so MUI counts it as the top
modal: a `StackedModal` panel's focus trap under it stands down, the focus
stays in the layer while it is open, and it goes back to what opened the layer
when it closes.

As an MUI `Modal` it also locks the page's scroll while it is open. When a
panel and its layer mount in the same render, the focus can land on the layer
itself instead of `initialFocusRef`: it still stays inside the layer. A layer
opened from a control inside the panel focuses `initialFocusRef`.

## `useEscapeKey`

`useEscapeKey(onEscape, { active, ignoreInsideDialog })` is the same Escape for
a pane that sits IN a screen rather than over it. With `ignoreInsideDialog`, a
key that landed inside a `role="dialog"` or `"alertdialog"` is left to that
dialog. On native it listens to Android's Back and consumes it.

## Why not `Dialog variant="fullscreen"`

The fullscreen `Dialog` opens at `zIndex.modal`, lifted only above held sheets,
so a second `StackedModal` panel (1310) covers it; and it moves the focus to
its paper, not to the way out. `TopLayer` is the layer above the stack.

## React Native

The same import path and props. The layer is a React Native `Modal`, which the
platform draws above every `Modal` opened before it; Escape (react-native-web)
and Android's Back close it through `onRequestClose`. The gaps are listed in
`NATIVE-NOTES.md`.
