# InlineText

Words that look like the text around them, but for what is given: a heavier
word inside a link, whoever draws the link, or a table cell's own words. Same
props on the web and on React Native.

```tsx
import { InlineText } from '@12-apps/ui/typography/InlineText';
import { Text } from '@12-apps/ui/typography/Text';

<Text color="secondary" size="sm">
  No account? <InlineText weight="semibold">Sign up</InlineText>
</Text>
```

| prop | type | notes |
|---|---|---|
| `color` | `Text`'s | left out: the colour around, on the web also while it changes (a link's hover); standing straight in a `Box` with a `text`, the colour that says |
| `size` | `Text`'s | left out: the size, the line height and the letter spacing around; given, it brings its own size and line height |
| `weight` | `Text`'s | left out: the weight around |
| `dataTestId` | `string` | on the element it draws |

- What is given wins over what is around. The font family and the letter spacing
  cannot be given: they are always the ones around.
- In a cell a caller draws, in a `Table` or a `DataGrid`, it takes the cell's own
  type, at the table's density.
- A `Text` inside a `Text` keeps its own look: use it for words that must not
  follow what is around them.
- It is an entry of its own, not a prop of `Text`, so a page that does not use
  it loads nothing for it.

Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).
