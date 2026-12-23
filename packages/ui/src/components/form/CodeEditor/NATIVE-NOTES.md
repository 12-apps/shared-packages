# CodeEditor on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- There is no Monaco: the native editor is a plain multiline `TextInput` with line numbers beside it. The code is drawn in one colour (the theme's foreground), with no syntax highlighting, folding, bracket matching, IntelliSense, multiple cursors or Monaco keybindings; Tab moves the focus instead of indenting.
- `minimap`, `autoFormat` and `onSave` (Ctrl+S) are Monaco's and are absent from the native types; the toolbar has no format button, since there is no formatter to run.
- `height` is a number of dp or the web's `"<n>px"`; any other CSS length (`25rem`, `50vh`) falls back to the default 400. The editor area is never shorter than 200, as on the web.
- `fontSize` is in dp, and the line height is 1.5 times it; Monaco takes its own line height from the font, so a line is a few points taller natively. The family is the theme's `monospaceFontFamily`, else Menlo on iOS and the platform's `monospace` elsewhere; the web asks for Monaco, Menlo, Ubuntu Mono or Consolas.
- The colours are the web editor's chrome (`CODE_EDITOR_CHROME`): its background, foreground, gutter border, line numbers and selection. A host's `uiInk.codeEditor` override reaches the web's Monaco theme only. The current line's number is drawn in the active colour; the line itself has no highlight band.
- The line numbers are read from the lines drawn a second time, clear, under the field, in the same font and width. A platform that lays the field's text out differently from a `Text` (Android's font padding, iOS's text container inset) can put a wrapped line's number a row off; react-native-web proves the alignment, no device was tried.
- The body scrolls the field, which never scrolls itself; it follows the caret's logical line, so in a wrapped line the caret can sit below the view until the next keystroke.
- Copy uses the browser's `navigator.clipboard`, so it works under react-native-web. A device has no clipboard without a native module, which this package does not depend on, so there the copy button is not drawn.
- Fullscreen opens the editor in the library's `ModalLayer` over the whole window, inside the safe area and above the keyboard; Back on Android and Escape under react-native-web leave it, as Escape does on the web. The toolbar comes along, so its exit button stays reachable, and focus comes back to the fullscreen button as it closes (in a browser: a device's `focus()` on a view does nothing).
- Each toolbar button keeps the web's 30 px round and reaches a 40 dp press area through `hitSlop` (`tapReach`), at every width, a phone in landscape too; the web's stay `IconButton size="small"`, 30 px.
- The placeholder is drawn in the theme's `text.secondary` for 4.5:1 contrast, or in the editor's line-number ink when `theme` forces the other scheme; the web's overlay uses `text.disabled` in both cases.
- There is no loading state: nothing is fetched, so `copy.loading` is never shown.
- The field has no accessible name of its own: the web's comes from Monaco, in English, and the shared copy has none to give.
- The test stories that drive Monaco (its `.monaco-editor` node, its tokens, its keybindings) are tagged `native-skip`; the shared `FormInteraction` story and `CodeEditor.native.test.tsx` prove the native build.
