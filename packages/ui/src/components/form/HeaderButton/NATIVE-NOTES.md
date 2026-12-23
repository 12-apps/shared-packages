# HeaderButton on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `fullWidth` is the web's.
- `aria-haspopup` reaches a browser (react-native-web) and nothing else: React Native has no word for it, so a device's screen reader says the button is collapsed or expanded (`aria-expanded`) and not that it opens a menu.
- `collapseBelow` reads the window's width, as the web's media query does.
- `data-panel-dismiss` is the web's: a screen shared by both builds may pass it, and the native button ignores it, because the native `Dialog` gives no control the first focus on a device (in a browser, react-native-web, it takes the first control, this one included).
- The `icon` and the `endIcon` draw in their own colour: React Native has no `currentColor` for a glyph to take from the button, so a disabled button fades them instead.
- `color="inherit"` draws in the theme's neutral inks, not the colour of what surrounds it; `contained` is the neutral solid fill.
- The label stays on one line.
