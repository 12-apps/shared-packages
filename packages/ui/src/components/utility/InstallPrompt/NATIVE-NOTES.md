# InstallPrompt on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- It renders nothing, by design: an app running on a device is already installed, and no device fires `beforeinstallprompt`, so there is never an install to offer. The props are the web's, so a shared screen passes the same ones to either build.
- `usePwaInstall` is inert: it always answers `{ canInstall: false, platform: 'unsupported', isInstalled: true }`, the same frozen object every render; `promptInstall` resolves `'unavailable'`, `dismiss` writes nothing, and `onInstalled`, `storageKey` and `dismissForDays` are ignored.
- `capturePwaInstallEvent` starts no listener and returns a teardown that does nothing; `readPwaInstallStash` always returns `null` and `resetPwaInstallStash` does nothing. `PWA_INSTALL_STASH_KEY` and `PWA_INSTALL_AVAILABLE_EVENT` are the web's values.
- Its stories are tagged `native-skip`: each one fires a synthetic browser install event to make the web card appear, which a device build never draws.
