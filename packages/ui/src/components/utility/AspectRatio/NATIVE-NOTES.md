# AspectRatio on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `sx` and the other MUI `Box` props are web-only: style the outer view with `style`.
- A `maxWidth`/`maxHeight` string is read only as `%` or `px`; any other CSS length is ignored.
