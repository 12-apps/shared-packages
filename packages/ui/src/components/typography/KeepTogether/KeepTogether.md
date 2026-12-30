# KeepTogether

A few words of a longer text that stay on one line: a name and what qualifies
it, a number and its unit. The text round them still wraps, at its own spaces.
Same props on the web and on React Native.

```tsx
import { KeepTogether } from '@12-apps/ui/typography/KeepTogether';
import { Text } from '@12-apps/ui/typography/Text';

<Text>
  Delivered by Ana <KeepTogether>Souza · DRIVER</KeepTogether>
</Text>

// Only where there is room: from 800 design px of the box named "list".
<Text>
  Delivered by Ana <KeepTogether from={800} container="list">Souza · DRIVER</KeepTogether>
</Text>

// Let go by a caller that measured and found no room.
<Text>
  Delivered by Ana <KeepTogether held={!released}>Souza · DRIVER</KeepTogether>
</Text>
```

| prop | type | notes |
|---|---|---|
| `children` | `ReactNode` | the words to hold: strings, and another `KeepTogether` for a part that stays whole once this one lets go (a line may end just before that part) |
| `from` | `number \| 'px(N)'` | hold them only while the container is at least this wide: design px through the type scale, or that very px, as in `Box` `below`; unset, at every width |
| `container` | `string` | the `Box container` that `from` measures; unset, the nearest one |
| `held` | `boolean` | default `true`; `false` lets the words go without unmounting them: they wrap beside the text before them, inside a word where they must |

- **It has no look of its own.** The size, the colour and the weight are the
  text's round it, and so is the line under or through it.
- **Words wider than the whole line wrap inside the piece.** They never run past
  the edge, on a 320 px screen with a large root font either. On a device that
  covers a `Text` that is all a `Table` or `DataGrid` cell draws. Beside another
  text, an icon or a chip it is not held to the cell: put the words in one
  `Text`, with the `KeepTogether` inside it. One inside a `Box` in the cell needs
  `minWidth={0}` and `shrink={1}` on that `Box`.
- **A box sized from its content is as wide as the held words**: a table's
  column, or a row's child with no `minWidth={0}`. Where that is too wide, give
  `from` a width they fit in, or measure and pass `held={false}`.
- **Leave the spaces at its edges outside it**: `Ana <KeepTogether>…`. Inside, the
  web drops them.
- **With `from` and no `Box container` round it, the words wrap** as any text. A word too long for
  the line breaks inside it, under `from` too.
- **For a whole text on one line**, use `Text`'s `noWrap`; to cut a long one with
  an ellipsis, `truncate`.

## Copying it, and reading it aloud

On the web the text is not changed. On native the words are the same and in the
same order, but while they are held a space is a no-break space (U+00A0) and a
mark a line may end at (a hyphen, a dash, `/`, `?`, `|`, `…`) has a word joiner (U+2060) on each side, which has no
width and no sound. So a copied piece looks the same, and an exact search for it in
another app may miss it; a value made to be copied (a key, a code) should not be
held.

Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).
