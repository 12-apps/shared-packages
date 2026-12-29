# KeepTogether on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- React Native cannot hold a piece of a text on one line, so while the words are held their spaces are no-break spaces and a zero-width word joiner follows each hyphen inside a word: a text copied from the screen carries those characters. On the web the text is unchanged.
- Held words wider than the whole line break at the line's edge, which may be inside a word; the web breaks them at a space first.
- With `held={false}` the words wrap beside what is before them; the web still takes the piece down whole where it fits a line of its own.
- It must be inside a `Text`: it draws words with no element round them.
