# QRCode on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `react-native-svg` has no `shape-rendering`, so there is no `crispEdges`. At a size that is not a multiple of the module count, module edges may be anti-aliased by one pixel. Scanners read it, but it is less sharp than the web's.
