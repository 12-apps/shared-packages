# HtmlFrame on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Needs `react-native-webview` (an optional peer, 13.3+) in the host: a native host that renders `HtmlFrame` installs it.
- Covered by unit tests with the web view mocked; not yet run on a device.
- No link goes anywhere: `http`, `mailto:`, `tel:` and new-window links are refused in the frame and never handed to the device. On the web a plain link may still load inside the frame.
- On Android the web view waits a moment for the app's answer and lets the address load INSIDE the frame when the answer is late (a busy JavaScript thread). Scripts stay off there too, and nothing opens outside the app.
- Android does not ask about a form sent with `method="post"`: its answer loads inside the frame. The web's sandbox refuses every form.
- Android does not ask about an `http` or `https` frame inside the document (an `<iframe>`): its page should load there, inside the frame. If that address answers with a file, the library's download listener might save it with no tap. Neither was run on a device.
- A document that turns dark itself (`color-scheme: dark`, or `light dark` in a dark app) may be unreadable on Android: the library makes the web view transparent over our white box, and desktop Chromium then draws such a document with white text and no ground. The web's cure is a style on the `<iframe>`, which has no native equivalent. Not run on a device, on Android or iOS.
- Forced dark on Android is left as the system sets it: we do not pass the library's `forceDarkOn`, and it then sets nothing. Whether an app in a dark theme darkens a plain document is not run on a device.
- The document draws at the web view's own text size, not the theme's type scale.
