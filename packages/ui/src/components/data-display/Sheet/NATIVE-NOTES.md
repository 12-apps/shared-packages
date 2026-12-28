# Sheet on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The sheet opens and closes without the web's slide and fade, as the native `Drawer` it is built on.
- It stands on the `bottom` or the `right` edge, in the sizes `md`, `lg` and `xl`. `position="top"` and `"left"`, and the sizes `xs`, `sm` and `full`, are web-only, so the native types leave them out.
- Dragging, swiping and snap points are web-only; `showHandle` draws the grab bar over a bottom sheet, and it takes no gesture. A right sheet draws none.
- `variant`, `color`, `glass`, `gradient`, `glow`, `pulse`, `elevation`, `header`, `loading`, `disabled`, `persistent`, `controlled`, `showOverlay`, `closeOnOverlayClick`, `closeOnEscape`, the event props other than `onOpenChange`, and the parts `SheetHeader`, `SheetContent`, `SheetFooter` and `SheetOverlay` are web-only.
- `open` alone decides: the close button, a press outside and Back call `onOpenChange(false)`, and the sheet stays until `open` turns false, as the web's does under `controlled`. The web's default closes itself.
- `asDialog` and `zIndex` are accepted and do nothing: every native sheet is a modal window over what opened it. Its `title` names the paper as a group, since React Native's `Modal` forwards no accessible name to the device; a sheet with no `title` has no name.
- `style` shapes the paper alone: its corners, `maxWidth`, `maxHeight` and, on a right sheet, `width`. Colours are the theme's. A length is a number, a `%` or a viewport unit, and is a share of the layer (the window less the safe area and the soft keyboard). `calc()`, `min()` and `max()` are refused by the types, and one that arrives all the same leaves the limit of the sheet's `size`.
- `fullHeight` lets a bottom sheet pass 640 px of width. A right sheet is always as tall as the window.
- The safe area is built in, and needs `react-native-safe-area-context`; with no `SafeAreaProvider` above, the insets are 0. The footer stands above the soft keyboard, and a focused field that the keyboard hid is scrolled back into view, as in `Drawer`.
- Content scrolls by itself between the header and the footer. When the room is too short for all three, the whole sheet scrolls as well. A list of your own that scrolls would be a scroller inside this one.
- The veil's test id is `<dataTestId>-backdrop`, where the web's catcher is `<dataTestId>-click-catcher`.
- The dark paper is the plain `background.paper`, without the white overlay MUI mixes into an elevated dark paper.
- In a browser (react-native-web) opening puts the keyboard on the first control, or on the sheet itself when the whole sheet scrolls, and closing gives it back to what had it, or, when that is gone (a menu's item, a button in an overlay that closed), to what opened that menu or that overlay; a caller that moves it on close keeps it there. On a device opening focuses nothing.
