# RichTextEditor on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Needs `react-native-webview` (an optional peer, 13.3+) in the host: the text is edited by a page inside a web view, and the toolbar, counter and prompts are drawn natively around it. They talk through `RichTextEditor.bridge.native.ts`.
- Covered by unit tests, with the web view and the page mocked at the bridge. Not yet run on a device. The native Storybook does not draw it (its stories are web-only, in `stories/`), and the native harness draws only the frame and the toolbar: a browser has no web view, so the page never loads there.
- `className`, `customItems` (their action takes the web's editor DOM node) and a string `height` are web-only. `height` is the text area's least height in dp.
- Link and image addresses are asked for in a dialog with one field, Cancel and OK, in place of the browser's `window.prompt`. The device's back button cancels it.
- The web view grows with its content, so the screen's own scroller scrolls the editor, and the caret is brought into view as it moves. The toolbar is not sticky: it scrolls away with a long text, where the web's stays at the top of the editor.
- The counter shows nothing until the page has counted the text, a moment after it loads.
- The buttons stay off until the page is ready. They have no tooltip: a long press does nothing, and the name is read by the screen reader.
