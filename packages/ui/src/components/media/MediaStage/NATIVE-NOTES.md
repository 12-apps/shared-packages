# MediaStage on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `StageVideo` and `StageEmbed` need `react-native-webview` (an optional peer, 13.3+) in the host; the entry imports it, so a host that uses only `StageImage` installs it too.
- Covered by unit tests, the web view replaced by a page jsdom runs; not yet run on a device.
- `data-*` attributes are dropped: a device has nowhere to put them.
- A video's `src` is an `https:` address: a file of the device does not open in the page.
- The backdrop blurs the picture at its full size and darkens it with a veil, where the web blurs a quarter-size copy and lowers its brightness.
- A screen React hides and shows again plays from the start, as on the web: its page is a new one. A screen that starts hidden opens its page when it is shown.
- A player script that dies half way is `offline` after `stallSeconds`, not at once.
