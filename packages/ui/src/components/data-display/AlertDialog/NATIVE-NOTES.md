# AlertDialog on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- It stands on the same layer as `Dialog` and `Drawer`, React Native's own `Modal`, and opens and closes without MUI's fade.
- MUI's `Dialog` props (`sx`, `component`, `container`, `maxWidth`, `fullWidth`, `slots`, `slotProps`, `disablePortal`, `keepMounted`, the focus-trap flags) and `className`, `style` and DOM attributes are web-only: the native types leave them out, and one spread in anyway is dropped, never forwarded. For the two things a caller used `sx` for, `showCloseButton={false}` hides the X, and a phone needs no width of its own. A native dialog is a window over the whole screen, so there is no `container` to put it in.
- `onClose` is told nothing: no event and no reason. Back, Escape and the backdrop call it alone; the X and Cancel call `onCancel` first.
- `variant="glass"` paints a 0.95 paper wash, where the web paints 0.1 over a 20px backdrop blur: React Native has no backdrop filter, and a thin wash alone lets the page's words read through the dialog's.
- `glow` is the halo alone, without the 1.05 brightness the web's filter adds. `pulse` is drawn as a hollow ring outside the paper, on the JavaScript thread, where the web animates a shadow.
- The dark paper is the plain `background.paper`, without the white overlay MUI mixes into an elevated dark paper.
- Every ink is held to WCAG contrast against the variant's own ground (4.5:1 for words, 3:1 for the icon and the X), so the X's light grey is a shade darker than the web's.
- The title and the words are set in MUI's default `h6` and `body1` numbers; a host that re-themes MUI's typography moves the web only.
- The phone layout (the icon over the title, the buttons sharing the row) is chosen by the window's width, below 480, where the web measures the space the dialog is given.
- With no `title`, the words keep clear of the X; on the web their first line can run under it.
- The words scroll between the title and the buttons, which stay in view. When room is short they give way down to one line, so the title and the buttons stay whole; in a window too short even for that, such as a phone on its side with the keyboard up, the whole paper scrolls as well and the words keep 120 px (less when they are shorter). When the keyboard takes room, the focused `TextInput` in `children` is scrolled back into view if that hid it. A list in `children` that scrolls by itself has to be given a height.
- The safe area needs `react-native-safe-area-context`; with no `SafeAreaProvider` above, the insets are 0 and the 32 px margin is all there is.
- Two buttons stand in a row only when they fit with the spinner in the confirm, there or not, so `loading` never turns the row into a stack; on the web a pair that just fits can stack as the spinner comes. The layout alone decides, by wrapping: the spinner's room is in it from the first frame, inside the confirm where the pair fills the row, at the empty start of the row elsewhere. So a paper as wide as its buttons is wider by the spinner from the start, a lone confirm's too.
- The loading spinner is iOS's small one there, 20 px, where the web and Android draw 16.
- `role="alertdialog"` reaches Android; iOS has no trait for it, and hears the title and the description spoken as the dialog opens. Android reads them from a live region.
- What react-native-web, and so the unit tests and Storybook, cannot prove, and only a phone can: that TalkBack and VoiceOver speak the question and then stand on the button `initialFocus` names (the event is sent when the window reports itself shown), the soft keyboard's own animation, a drag that passes from the words to the paper on Android, and the hardware Back button.
