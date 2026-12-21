# Overflow on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- A view reports its width only through its layout event: the measured view must carry the hook's `onLayout` (or spread `measureProps`), else `width` stays `0` and every item stays inline.
