# UploadButton on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- A device has no file dialog, so the host passes `pickFiles`, which is required, and the callbacks carry a `PickedFile` instead of a `File`.
- There is no drag on a device: the `dropzone` variant is a large pressable, with no drag tint, and `copy.dropReady` is never said.
- `copy.dropzoneHint` is drawn as given, and the packs' words may speak of dragging: a native host passes a hint of its own.
- The button cannot close a picker that is already open; an answer that comes after the button is gone or disabled is dropped. One case is not: the button was disabled while a Suspense boundary hid it, and the answer comes before it is shown again.
- When the button goes away during an upload, the file on its way finishes and no further file of the selection starts; on the web the rest still go. `React.Activity` counts as going away while it hides the button: if it is still hidden when the file on its way ends, the rest are not sent, and if it is still hidden when a picker's answer comes, the answer is dropped. Shown again before that, the selection goes on, and the bar stands still until the file on its way ends. A Suspense boundary that hides the button stops nothing.
- While uploading the control takes no press. On a device it is disabled; under react-native-web it is not, so the keyboard’s focus stays on it. The button is drawn faded then; the drop area is not, as on the web, though it takes no press where the web’s still does.
- The three button variants are this library's own native `Button`, so they follow its sizes and not MUI's raw `Button`.
- The bar is the native `Progress`, whose track is 10% of the colour: the empty part is much paler than the web's, about 38%. The fill and the words are the same.
- The drop area is 168 px high against the web's 175, and its focus ring is the library's 2 px primary one, not the browser's own.
- Pressing the drop area paints what hovering it paints on the web.
- iOS has no live region, so the progress is spoken by quarters and the error outright.
- The type is MUI's default `body1`, `body2` and `caption` as numbers: a host that re-themes those variants moves the web half and not this one.
