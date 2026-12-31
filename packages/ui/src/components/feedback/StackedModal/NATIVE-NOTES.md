# StackedModal on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Each panel is a React Native `Modal`, and the `Modal` is the dialog: react-native-web gives `role="dialog"` to its own container, which carries the panel's `aria-labelledby` (the title) and `aria-describedby` (the body). No inner element has the role.
- A panel appears and leaves at once: the web's slide in from the right and the receding panel's expand/contract keyframes are not drawn. A receding panel is drawn at the whole window's width at once, as the web's keyframes end.
- The stack's z-index ladder does nothing here: a `Modal` opened later is drawn above an earlier one, which is the order the stack keeps. So a background panel (two or more above it) stays mounted, hidden, as on the web: mounted again on the way back, it would be drawn over the panels above it.
- `closeOnEsc` covers Escape under react-native-web and Android's Back, both through `Modal`'s `onRequestClose`. There is no focus trap and `disableFocusTrap` does nothing: the platform's modal keeps the focus.
- The phone/computer line (600px) and the panel's width read `useWindowDimensions()`, where the web reads the theme's breakpoints; a host that re-themes MUI's breakpoints moves the web only.
- `glass` draws the scrim without its 4px blur: React Native has no backdrop filter. `disableBackdrop` draws no scrim; the empty area still answers a press as the backdrop.
- The loading skeleton is static tinted blocks, without MUI's wave.
- `StackedModalContent` is a padded `View` (24px), not MUI's `DialogContent`: it takes `style`, not `sx`.
- With a `gutter` the header bar is as tall as what it holds plus the gutter, as on the web; without one it keeps its 64px minimum. `fillContent` grows the content (`flexGrow`), where the web gives it the height of the body.
- The back and close glyphs are drawn at the web's 30px, and a press lands across 40px round them (`hitSlop`), the touch floor; the web's buttons take clicks at 30px.
- The body is a `ScrollView`: the first tap on a button in it does its work while the keyboard is up.
- With `fillTitle` a `navigationTitle` that is a node is held by a `View`, not a `Text`: the one-line cut the web's title has is then the node's own to set. A string still ends in an ellipsis.
