# SearchPalette on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- It is a panel, not an overlay, and has no back handler: the host that opens it answers the hardware back button. `onClose` runs only for the Escape of an attached keyboard.
- The host also keeps the panel above the soft keyboard, by giving it a parent with a height: the field and the chips stay put and the results scroll in what is left.
- The soft keyboard's submit key does what Enter does on the web: it selects the active row, or submits all from the footer, and the keyboard stays up.
- The ghost text is drawn and cannot be accepted: a soft keyboard has no Tab or arrow key. Tapping its row selects it instead.
- There is no hover highlight. The active row starts at the first and moves with the arrows of an attached keyboard; a pressed row shows a wash.
- `submitKeyLabel` is absent from the native types, and the footer draws no key hint or return glyph: it names a key of a physical keyboard.
- `className` is web-only; the native card takes `style`.
- The placeholder and the ghost text are drawn in `text.secondary` at full strength. The web fades them to 0.42 and 0.6, under the 4.5:1 a text needs.
- An avatar lead is the house `Avatar` in `neutral`, with 14px initials; the web draws MUI's grey one with 13.6px initials.
- An icon given to a lead, a trailing slot or a chip is drawn as given. The web tints it through CSS `color`; React Native has no inheritance, so pass an `<Icon size color>` in the ink you want.
- A row is at least 40px tall, for a finger; the web's shortest row is 36px.
- The dark card is the theme's plain `background.paper`; MUI lightens a raised `Paper` in dark mode.
- Text is set in MUI's own numbers (`body1`, `body2`, `caption`); a host that re-themes MUI's typography variants moves the web only.
