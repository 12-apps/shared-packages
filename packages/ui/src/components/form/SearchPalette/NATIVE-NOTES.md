# SearchPalette on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- It is a panel, not an overlay, and has no back handler: the host that opens it answers the hardware back button. `onClose` never runs on a device, so the host also closes the panel; it runs for Escape only under react-native-web.
- The host also keeps the panel above the soft keyboard, by giving it a parent with a height: the field and the chips stay put and the results scroll in what is left.
- The soft keyboard's submit key does what Enter does on the web, and the keyboard stays up. On a device the first row is the active one, so it selects the first result, or submits all when there are none.
- The ghost text is drawn and cannot be accepted: a soft keyboard has no Tab or arrow key. Tapping its row selects it instead.
- There is no hover highlight; a pressed row shows a wash. The arrows move the active row only under react-native-web: a device reports no arrow key to a text input, an attached keyboard's included, so there the first row stays active.
- `submitKeyLabel` is absent from the native types, and the footer draws no key hint or return glyph: it names a key of a physical keyboard.
- `className` is web-only; the native card takes `style`.
- The placeholder and the ghost text are drawn in `text.secondary` at full strength. The web fades them to 0.42 and 0.6, under the 4.5:1 a text needs.
- An avatar lead is the house `Avatar` in `neutral`, with 14px initials; the web draws MUI's grey one with 13.6px initials.
- An icon given to a lead, a trailing slot or a chip is drawn as given. The web tints it through CSS `color`; React Native has no inheritance, so pass an `<Icon size color>` in the ink you want.
- A row is at least 40px tall, for a finger; the web's shortest row is 36px.
- The dark card is the theme's plain `background.paper`; MUI lightens a raised `Paper` in dark mode.
- Text is set in MUI's own numbers (`body1`, `body2`, `caption`); a host that re-themes MUI's typography variants moves the web only.
