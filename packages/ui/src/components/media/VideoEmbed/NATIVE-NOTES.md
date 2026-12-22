# VideoEmbed on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Needs `react-native-webview` (an optional peer, 13+) in the host: a native host that renders `VideoEmbed` installs it.
- Covered by unit tests with the web view mocked; not yet run on a device.
- With no connection, `offline` comes after the 20 s of silence: there is no `navigator.onLine` to answer at once.
- `autoPlay` does not move the screen reader's focus to the player.
