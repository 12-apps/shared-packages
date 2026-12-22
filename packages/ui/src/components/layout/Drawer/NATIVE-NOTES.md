# Drawer on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The drawer opens and closes without the slide the web gets from MUI's `Slide`.
- `variant="glass"` paints a 0.95 paper wash inside its primary hairline, where the web paints 0.1 over a 20px backdrop blur: React Native has no backdrop filter, and a thin wash alone lets the page's words read through the drawer's.
- Every native drawer is modal. `persistent`, `temporary` and `keepMounted` are web-only, so the native types leave them out: a closed drawer is unmounted, and a panel docked beside a page is a `View` around `DrawerHeader` and `DrawerContent`.
- MUI's focus-trap props (`disableEnforceFocus`, `disableAutoFocus`, `disableRestoreFocus`) are inert: `Modal` is a window of its own and keeps the focus. They are dropped, never forwarded.
- `paperSx`, `className`, `style` and DOM attributes are web-only; `paperStyle` asks for the paper's corners, `maxWidth` and `maxHeight` on both renderers.
- The safe area is built in: the paper pads the insets of the window edges it touches, and a `bottom` drawer stops under the status bar. The web pads with `env(safe-area-inset-*)` through `paperSx`. It needs `react-native-safe-area-context`; with no `SafeAreaProvider` above, the insets are 0.
- A length in `dvh`, `vh`, `dvw` or `vw` is the same share of the layer, which is the window less those insets and the soft keyboard. `calc()` is refused by the types: React Native has none.
- `DrawerContent` is a `ScrollView`, so its padding lives on the scrolling content container. At any depth in the drawer it is the one scroller, and the header and foot around it stay in view. A wrapper around the slots has to be able to shrink, as on the web: `flexShrink: 1`, not `flex: 1`, which React Native collapses in a paper that hugs its content. Without a `DrawerContent` the drawer scrolls all its children; another child that scrolls, such as a list, passes `scroll={false}`.
- `aria-label` and `aria-labelledby` name the paper, as a group: React Native's `Modal` forwards no accessible name to the device.
- The dark paper is the plain `background.paper`, without the white overlay MUI mixes into an elevated dark paper.
- Titles and raw text children are set in MUI's default `h6` and `body1` numbers; a host that re-themes MUI's typography moves the web only.
