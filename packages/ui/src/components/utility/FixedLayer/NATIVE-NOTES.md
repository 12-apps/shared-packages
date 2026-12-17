# FixedLayer on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- There is no native `Portal` yet (FUT-7278): the layer is `position: absolute` in the view it is written in, so it holds the screen's edge only when it is written in the screen's root view, beside the `ScrollView`.
- There is no page column on a device: `width="column"` and `width="screen"` both span the parent view; `screen` also pads the left and right safe-area insets.
- With no `SafeAreaProvider` above it, the insets are 0.
- `fixedLayerRoom()` is a web CSS variable: a native page pads its end with the height `onHeightChange` reports.
