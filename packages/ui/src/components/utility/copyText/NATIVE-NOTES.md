# copyText on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- On a device the text goes through React Native's `Clipboard` (deprecated, but the only one this package may depend on), which reports nothing back: the answer is `true` once the call returns. Under react-native-web it is the browser's `navigator.clipboard`, and on a page without one react-native-web's own copy command, where the web build answers `false`.
