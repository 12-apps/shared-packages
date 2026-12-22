# VideoEmbed on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Needs `react-native-webview` (an optional peer, 13.3+) in the host: a native host that renders `VideoEmbed` installs it.
- Covered by unit tests with the web view mocked; not yet run on a device.
- The player's own links (its title, "Watch on YouTube") open outside the app, in the device's browser or the app that takes the address, and the web view refuses to leave the player's page. This follows the web view library's source; no device ran it, iOS or Android.
- A `title` that changes while the player is up reaches the web view's label, not the frame's own title.
- With no connection, `offline` comes after the 20 s of silence: there is no `navigator.onLine` to answer at once.
- `autoPlay` does not move the screen reader's focus to the player.
