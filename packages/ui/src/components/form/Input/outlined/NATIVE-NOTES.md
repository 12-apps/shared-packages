# Input/outlined on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- One native component with the generic `form/Input`, typed to `outlined`, `glass` and `gradient`: every gap of `form/Input` holds here, `InputLabelProps`, `inputProps` and `sx` included. The web splits the entry to leave MUI's other inputs out of a bundle; the native field has none to leave out.
