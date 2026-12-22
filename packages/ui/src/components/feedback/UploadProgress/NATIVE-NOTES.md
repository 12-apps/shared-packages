# UploadProgress on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- iOS has no live region, so each stage word is spoken outright when it appears or changes; a browser and Android read `aria-live`.
- The spinner is `Progress`'s own circular one, whose arc keeps one length: the web's `CircularProgress` is a constant arc here too (`disableShrink`), but this one is a quarter of the circle and the web's is about two thirds.
- The type is MUI's default `body2` and `caption` as numbers: a host that re-themes those two variants moves the web half and not this one.
