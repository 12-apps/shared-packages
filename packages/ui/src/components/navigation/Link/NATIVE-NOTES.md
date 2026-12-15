# Link on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- A device has no address bar and no new tab: a press moves through the bound navigator (an `external` link through the binding's `openExternal`, else `Linking.openURL`), and `href` is set only under react-native-web, where the text is an anchor. `onClick` cannot cancel the move on a device; it runs, then the navigator moves.
- The text link carries no underline: the web draws one on hover, which a touch screen does not have.
