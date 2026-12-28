# Sonner on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `position`, `theme`, `expand`, `richColors` and `closeButton` are not on the native `Toaster`: the web takes them and does nothing with them. The toasts stand at the top right, as on the web, and below the `sm` breakpoint (600) they span the screen between its margins.
- `id` is not in the native `SonnerProps`, and the `SonnerToasterProps` type is not exported: the web ignores the first and uses the second nowhere.
- On a screen the toasts are drawn in the view `SonnerProvider` is written in, not through a `Portal`. Mount one provider, in the screen's root view and outside any `SafeAreaView` (it pads the insets itself; with no `SafeAreaProvider` they are 0). As on the web, `toast` speaks to the last provider mounted, and to none once any provider unmounts.
- Written in a modal of this library, `SonnerProvider` draws its toasts in that modal's own `PortalHost`, at the edge of the window, over a `nonModal` `Popover` and under an open list; `Toast/NATIVE-NOTES.md` lists the modals and what this means for the contexts and for React Native's own `Modal`.
- On Android the toasts' layer has elevation 24 on a screen, so a bottom bar or a floating button in the same view is drawn under it. A native `Dialog` is a window of its own and covers a toast raised under it.
- A toast slides in from the right, unless the reader asked for less motion, and leaves with no motion; the web fades and collapses it.
- `glass` is the opaque paper with the primary hairline, not the web's 0.1 wash: React Native has no backdrop blur, and the wash without it is unreadable over the page.
- The "+N more" line stands on paper; the web writes it bare over the page.
- A toast with no time limit (`persistent`, a `duration` of 0 or one longer than a timer holds, as `Infinity`, or `loading`) always has its close button, also with `closable={false}`: it may cover the screen only because it can be sent away.
- `onDismiss` runs when the close button is pressed and `onClose` once a toast has left, for any reason but its provider going away. The web takes both and calls neither.
- `dismiss()` takes the toasts away at once; the web's leave after 300 ms, along with any toast raised meanwhile.
- When the toasts are taller than the room for them, clear of the insets and the keyboard, they scroll, starting at the newest. On iOS a touch in the gap between two toasts may stop at the list instead of reaching the screen; not seen on a device.
- The action and cancel buttons are the native `Button`: its corner, its label held at a readable contrast and drawn as it is written; a label longer than its room wraps. The web's follow the MUI theme.
- An error or an `important` toast interrupts the screen reader and every other waits its turn, by live region on Android and by an announcement on iOS. The announcement reads the text inside `title` and `description`; an element that takes its text by another prop is not spoken.
- The text sizes are MUI's defaults for `body2`; a host that changes them in its MUI theme changes only the web.
