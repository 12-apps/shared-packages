# TopLayer on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The layer is a React Native `Modal`, drawn above every `Modal` opened before it; there is no z-index. react-native-web gives `role="dialog"` to the `Modal`'s own container, which carries `label` as its `aria-label`.
- `useEscapeKey` listens to Android's Back on a device; `ignoreInsideDialog` does nothing there, because a native dialog is its own `Modal` and takes Back first.
- On iOS, VoiceOver's two-finger scrub closes the layer as Escape does, and does nothing with `closeOnEscape={false}`; react-native-web has no such gesture.
- `initialFocusRef` is focused once the layer is shown; a device without a keyboard has no visible focus.
- In a browser the page's own document does not scroll while a layer is open, as under the web's; a device has no document, and a `ScrollView` under the layer is out of reach there and in a browser.
