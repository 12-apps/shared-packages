# InlineText on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Outside any ui `Text`, any text `Link` and any cell of a `Table` or a `DataGrid` there is no look to take, so the words are drawn as a `Text` with what is given and its own defaults. The web takes the look of any element around.
