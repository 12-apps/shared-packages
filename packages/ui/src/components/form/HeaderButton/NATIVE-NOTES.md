# HeaderButton on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `endIcon`, `aria-haspopup`, `aria-expanded`, `fullWidth` and `collapseBelow` are the web's: the native button collapses below `md`.
- `data-panel-dismiss` is the web's: a screen shared by both builds may pass it, and the native button ignores it, because the native `Dialog` gives no control the first focus on a device (in a browser, react-native-web, it takes the first control, this one included).
- The `icon` draws in its own colour: React Native has no `currentColor` for a glyph to take from the button, so a disabled button fades it instead.
- `color="inherit"` draws in the theme's neutral inks, not the colour of what surrounds it; `contained` is the neutral solid fill.
- The label stays on one line.
