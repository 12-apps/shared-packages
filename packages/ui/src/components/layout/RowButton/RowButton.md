# RowButton

A row of a list that is one button: the row's words, its chip and its mark
inside, the whole row the target and one tab stop. It lays out with `Box`'s
own props, so a row keeps its padding, gap and the line above it.

```tsx
import { RowButton } from '@12-apps/ui/layout/RowButton';

<List>
  <List.Item>
    <RowButton aria-label={`Open ${device.name}`} onClick={() => open(device)} direction="row" align="center" gap={1.25} py={1.25} bordered="top">
      <Icon name="PrintOutlined" />
      <Text weight="semibold">{device.name}</Text>
      <Chip label="Connected" />
    </RowButton>
  </List.Item>
</List>
```

| prop | type | notes |
|---|---|---|
| `onClick` | `() => void` | the press |
| `aria-label` | `string` | required: the button's name, since its content is a row of words |
| `disabled` | `boolean` | |
| every `Box` layout prop | | `p`, `gap`, `direction`, `align`, `bordered`, `position`… (not `scroll`) |

The web is a `<button type="button">` with the button's own border, padding,
ground and font reset, a hover wash (`action.hover`) where there is a pointer
and a 2px primary ring for the keyboard. Put nothing interactive inside: a
button cannot hold another control. Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).
