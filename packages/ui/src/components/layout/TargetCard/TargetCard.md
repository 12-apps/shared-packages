# TargetCard

A card whose heading holds the one button and whose whole surface is that
button's target: a press anywhere opens it, the keyboard reaches one stop, and
the heading stays in the page's outline. Use it for a tile that opens one
thing. A row of a list is a `RowButton`; a card that holds its own controls is
a `Card`.

```tsx
import { TargetCard } from '@12-apps/ui/layout/TargetCard';

<TargetCard as="li" heading={type.name} onClick={() => open(type.id)} icon={<Icon name="PrintOutlined" />}>
  <Text variant="body" size="sm" color="secondary">{type.subtitle}</Text>
  <Box mt="auto"><Text variant="body" size="sm">{type.status}</Text></Box>
</TargetCard>;
```

| prop | type | notes |
|---|---|---|
| `heading` | `string` | required: the heading's words and the button's name |
| `onClick` | `() => void` | required: the press, wherever it lands |
| `headingLevel` | `'h1'`…`'h6'` | `h2` by default (web) |
| `icon` | `ReactNode` | a decorative mark above the heading, hidden from screen readers |
| `children` | `ReactNode` | text under the heading; nothing interactive |
| `as` | `'li'`, `'article'`… | the element the card is (web), a `div` by default |
| `ref` | | the button (native: the `Pressable`), to move the focus to it |
| `dataTestId` / `testID` | `string` | on the card; the web button takes `<id>-open` |
| `Box` layout props | | margin, padding, `gap`, `bg`, `radius`, `bordered`, `borderColor`, sizes (not `maxHeight`), flex… (not `transition`, a `soft-*` ground or the `on-sunken` edge, which are `Box`'s) |

The card is a bordered column on `background.paper`: a divider border, a corner
of three times the theme's base radius, padding 2, gap 0.75 and `minWidth: 0`.
Each is replaced by the prop of the same name.

On the web the button's `::after` covers the card, the border takes the primary
colour under any pointer (a finger included), the card draws a 2px primary ring
while the button has `:focus-visible`, and the button keeps a 40px target of its
own without growing the heading's line. Put nothing interactive in the card: the
button lies over it. Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).
