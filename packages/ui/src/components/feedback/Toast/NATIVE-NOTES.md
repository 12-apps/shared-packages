# Toast on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- On a screen the toasts do not go through the native `Portal`: `ToastContainer` is drawn in the view it is written in, so write it once in the screen's root view, beside the `ScrollView` and outside any `SafeAreaView` (it pads the insets itself; with no `SafeAreaProvider` they are 0).
- Written in a `feedback/Modal`, `Dialog`, `Drawer`, `Sheet`, `UsableModal`, `StackedModal`, `AlertDialog`, `TopLayer` or modal `Popover`, it goes by itself to the `PortalHost` that modal has of its own: the toasts stand at the edge of the window, as on the web, not of the modal's panel. They are over a `nonModal` `Popover` and under an open list, a `Tooltip` or what a caller puts in a `Portal`; the web's are over those too. There they are drawn under that host, so of the React contexts around the container only the ui theme reaches an element given as a `message`. In a `PortalHost` the app mounted inside a modal they are drawn in their place. In React Native's own `Modal` opened from inside a library modal they are drawn by that modal, under the one they are written in, so mount a `PortalHost` in it.
- On Android the toasts' layer has elevation 24 on a screen, so a bottom bar or a floating button in the same view is drawn under it; a sibling with a higher elevation still covers it. Read in React Native's source and tested on the style, not seen on a device.
- At the bottom the toasts rise over the keyboard wherever the root view starts, a header above it included. The rise was driven in a browser with a simulated keyboard, not seen on a device; an Android host drawn edge-to-edge with React Native's `edgeToEdgeEnabled` off may fall short by the status bar's height.
- A native `Dialog` is a React Native `Modal`, a window of its own: it covers a toast raised under it.
- Below the `sm` breakpoint (600) the six positions are two, top or bottom, and a toast spans the screen between its margins; from there up, left, center and right are kept.
- A raised toast with no time limit (`persistent`, a `duration` of 0 or one longer than a timer holds, as `Infinity`) always has its close button, also with `closable={false}`: it may cover the screen only because it can be sent away. A `Toast` drawn on its own follows its props.
- `glass` is the opaque paper with the primary hairline, not the web's 0.1 wash: React Native has no backdrop blur, and the wash without it is unreadable over the page.
- An error interrupts the screen reader and every other variant waits its turn, by live region on Android and by an announcement on iOS. The announcement reads the text inside `message`; an element that takes its text by another prop is not spoken.
- The action's label is drawn as it is written; the web's follows the MUI theme's `button.textTransform`, upper case by default.
- `className` is web-only; `style` on `Toast` takes its place.
