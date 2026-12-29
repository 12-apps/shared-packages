# KeepTogether on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- React Native cannot hold a piece of a text on one line, so while the words are held their spaces are no-break spaces and a zero-width word joiner stands on each side of a mark a line may end at (a hyphen, a dash, `/`, `?`, `|`, `…`): a text copied from the screen carries those characters. On the web the text is unchanged.
- Held words wider than the whole line break at the line's edge, which may be inside a word, in a `Table` or `DataGrid` cell too; the web breaks them at a space first.
- It must be inside a `Text`: it draws words with no element round them.
