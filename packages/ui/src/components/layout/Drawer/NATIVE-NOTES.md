# Drawer on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The drawer opens and closes without the slide the web gets from MUI's `Slide`.
- `variant="glass"` paints its 0.1 paper wash and primary hairline without the 20px backdrop blur: React Native has no backdrop filter.
- Every native drawer is modal. `persistent`, `temporary` and `keepMounted` are web-only, so the native types leave them out: a closed drawer is unmounted, and a panel docked beside a page is a `View` around `DrawerHeader` and `DrawerContent`.
- MUI's focus-trap props (`disableEnforceFocus`, `disableAutoFocus`, `disableRestoreFocus`) are inert: `Modal` is a window of its own and keeps the focus. They are dropped, never forwarded.
- `paperSx`, `className`, `style` and DOM attributes are web-only; `paperStyle` asks for the paper's corners, `maxWidth` and `maxHeight` on both renderers.
- The safe area is built in: the paper pads the insets of the window edges it touches, and a `bottom` drawer stops under the status bar. The web pads with `env(safe-area-inset-*)` through `paperSx`. It needs `react-native-safe-area-context`; with no `SafeAreaProvider` above, the insets are 0.
- A length in `dvh`, `vh`, `dvw` or `vw` is the same share of the layer, which is the window less those insets and the soft keyboard. `calc()` is refused by the types: React Native has none.
- `DrawerContent` is a `ScrollView`, so its padding lives on the scrolling content container. Children that are neither slot get a `ScrollView` of their own; a wrapper around the slots passes `scroll={false}`, so there is one scroller.
- The dark paper is the plain `background.paper`, without the white overlay MUI mixes into an elevated dark paper.
- Titles and raw text children are set in MUI's default `h6` and `body1` numbers; a host that re-themes MUI's typography moves the web only.
