# BreakAfter on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `after` does nothing: React Native has no `<wbr>`, and a zero-width space would be copied with the text. A text too long for its line wraps where the platform wraps it, which may be in the middle of a part.
- It must be inside a `Text`: it draws words with no element round them.
