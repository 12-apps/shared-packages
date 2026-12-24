# CardGrid on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `className` and the DOM `containerRef` are web-only.
- The columns come from the grid's own measured width, so the first frame lays the cards out at `cardWidth` and the next one at their real width.
- Each card sits in a cell as tall as its row, but does not fill that cell by itself as a CSS grid item does: a card alone in its cell that should match its neighbours' height takes `flexGrow: 1`. Among several cards that one component draws, each is already as tall as its row, and `flex`, `flexGrow`, `flexShrink` and `flexBasis` do nothing, as in a CSS grid: each keeps to its column. In a grid that is itself a cell of a `SettingGrid`, the setting cards fill theirs.
- In a right-to-left layout, a card with its own width or side margins, among several that one component draws, keeps its column, but its side margins are not mirrored, nor is the side it sits on.
- A null or `false` child takes no place in the `scroll` rail, and a fragment's children are cards of their own; the web's `Children.count` counts the first and takes the second as one card.
- In `fixed` and `fluid`, a component that draws several `SettingCard`s, `SettingToggle`s, `SettingGroup`s or `SettingGrid`s as one child, and nothing else, gets a column for each, as on the web. Anything else it draws several of, a plain `Card` or a host's own view, is stacked in one column for now, as is any mix of the two: put such pieces straight in the grid, or in a fragment, and each has its column. On a device this needs React Native 0.82 or later: before it, all of them are stacked. In `scroll` a component is one card however much it draws, as on the web.
- `scrollLabel` is native only. In a browser it names the `scroll` row, a `group`, which the web build leaves with no role and no name; a device never stops on the row, so it says nothing there.
