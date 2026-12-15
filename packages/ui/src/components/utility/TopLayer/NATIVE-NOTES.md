# TopLayer on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The layer is a React Native `Modal`, drawn above every `Modal` opened before it; there is no z-index. react-native-web gives `role="dialog"` to the `Modal`'s own container, which carries `label` as its `aria-label`.
- `useEscapeKey` listens to Android's Back on a device; `ignoreInsideDialog` does nothing there, because a native dialog is its own `Modal` and takes Back first.
- `initialFocusRef` is focused when the layer opens; a device without a keyboard has no visible focus.
