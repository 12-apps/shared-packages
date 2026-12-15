# UsableModal on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The surface is chosen from `useWindowDimensions()` (a sheet below 600px), where the web reads the theme's `sm` media query; a host that re-themes MUI's breakpoints moves the web only.
- Both surfaces are bundled: Metro builds one file, so there is no chunk to fetch on the first opening and no chunk recovery.
- The sheet is the edge-to-edge bottom sheet with a grip that `feedback/Dialog`'s `side-panel` draws below 900px, not `data-display/Sheet`: no swipe down to close. It closes from its ✕, the backdrop, Escape (react-native-web) and Android's Back.
- The sheet does not pad the bottom safe area itself, as the `side-panel` sheet does not: a host whose sheet meets a home indicator pads its footer.
