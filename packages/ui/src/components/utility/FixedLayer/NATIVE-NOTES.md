# FixedLayer on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The layer does not go through the native `Portal`: it is `position: absolute` in the view it is written in, so it holds the screen's edge only when it is written in the screen's root view, beside the `ScrollView`.
- There is no page column on a device: `width="column"` and `width="screen"` both span the parent view; `screen` also pads the left and right safe-area insets.
- With no `SafeAreaProvider` above it, the insets are 0.
- `fixedLayerRoom()` is a web CSS variable: a native page pads its end with the height `onHeightChange` reports.
- Write the layer outside any `SafeAreaView`: it pads the edge's inset itself, so inside one the inset is padded twice.
- The native `AppFrame` publishes no `--app-bottom-inset`: a bottom layer does not stand on a docked bottom bar, it sits on the root view's edge.
- `offsetVar` changes nothing: a device has no CSS variables, so the layer stands at `offset`, plus the edge's safe-area inset.
- `disablePortal` moves nothing: there is no portal to turn off. As on the web, a `Button type="submit"` in the layer sends the form around it only with `disablePortal`.
