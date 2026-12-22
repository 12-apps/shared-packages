# Drawer on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The drawer opens and closes without the slide the web gets from MUI's `Slide`.
- `variant="glass"` paints a 0.95 paper wash inside its primary hairline, where the web paints 0.1 over a 20px backdrop blur: React Native has no backdrop filter, and a thin wash alone lets the page's words read through the drawer's.
- Every native drawer is modal. `persistent`, `temporary` and `keepMounted` are web-only, so the native types leave them out: a closed drawer is unmounted, and a panel docked beside a page is a `View` around `DrawerHeader` and `DrawerContent`.
- MUI's focus-trap props (`disableEnforceFocus`, `disableAutoFocus`, `disableRestoreFocus`) are inert: `Modal` is a window of its own and keeps the focus. They are dropped, never forwarded.
- `paperSx`, `className`, `style` and DOM attributes are web-only; `paperStyle` asks for the paper's corners, `maxWidth` and `maxHeight` on both renderers.
- The safe area is built in: the paper pads the insets of the window edges it touches, and a `bottom` drawer stops under the status bar. The web pads with `env(safe-area-inset-*)` through `paperSx`. It needs `react-native-safe-area-context`; with no `SafeAreaProvider` above, the insets are 0.
- A length in `dvh`, `vh`, `dvw` or `vw` is the same share of the layer, which is the window less those insets and the soft keyboard. `calc()` is refused by the types: React Native has none.
- `DrawerContent` is a `ScrollView`, so its padding lives on the scrolling content container. Directly in the drawer, or in a fragment, it is the one scroller, and the header and foot around it stay in view while they leave it 120 px. Behind a wrapper (`View`, `Box`, `Stack`, a component of your own) the drawer scrolls everything together, header and foot included: React Native cannot tell whether a wrapper would shrink, and one that does not would push the foot out of reach. To pin the foot, put the slots directly in the drawer and name it with `aria-label` instead of a named wrapper. A sibling of `DrawerContent` that sets `flex: 1` shares its room with it, and is cut if it does not scroll. Without a `DrawerContent` the drawer scrolls all its children; a child that fits the paper and scrolls by itself, such as a list, takes `scroll={false}`.
- `aria-label` and `aria-labelledby` name the paper, as a group: React Native's `Modal` forwards no accessible name to the device.
- The dark paper is the plain `background.paper`, without the white overlay MUI mixes into an elevated dark paper.
- Titles and raw text children are set in MUI's default `h6` and `body1` numbers; a host that re-themes MUI's typography moves the web only.
