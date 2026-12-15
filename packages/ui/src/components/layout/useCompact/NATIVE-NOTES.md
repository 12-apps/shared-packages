# useCompact on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Native compares the WINDOW width (`useWindowDimensions()`) with `px`; the web asks `matchMedia`, which reads the viewport. In a split screen or a resizable window both follow the app's own window, so the two agree.
