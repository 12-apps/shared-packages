# useReveal on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Only the library's own scrollers are moved. A host's plain `ScrollView` or `FlatList` is not heard of, and a block in one stays where it is.
- `followBlock` measures the block and the watched views about ten times a second while they settle, since a device has no `ResizeObserver`; the web is told of each change.
- What a keyboard that is up covers counts as out of view. A browser takes the keyboard off the page's room by itself.
- Until the device has said whether the reader asked for less motion, in the first moments of the caller, a reveal moves at once and not smoothly.
