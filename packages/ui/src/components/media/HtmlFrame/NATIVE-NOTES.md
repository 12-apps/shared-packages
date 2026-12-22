# HtmlFrame on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Needs `react-native-webview` (an optional peer, 13.3+) in the host: a native host that renders `HtmlFrame` installs it.
- Covered by unit tests with the web view mocked; not yet run on a device.
- No link goes anywhere: `http`, `mailto:`, `tel:` and new-window links are refused in the frame and never handed to the device. On the web a plain link may still load inside the frame.
- On Android the web view waits a moment for the app's answer and lets the address load INSIDE the frame when the answer is late (a busy JavaScript thread). Scripts stay off there too, and nothing opens outside the app.
- Android does not ask about a form sent with `method="post"`: its answer loads inside the frame. The web's sandbox refuses every form.
- The document draws at the web view's own text size, not the theme's type scale.
