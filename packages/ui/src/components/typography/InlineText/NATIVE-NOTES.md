# InlineText on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Outside any ui `Text` there is no look to take, so the words are drawn as a `Text` with what is given and its own defaults. The web takes the look of any element around. A `Link` standing alone, outside any `Text`, is one of those places: inside a sentence the words take the link's colour.
