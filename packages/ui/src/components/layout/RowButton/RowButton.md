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
| `aria-label` | `string` | optional: the button's name when it must say more than the row shows ("Open Kitchen printer"). Unset, the row is named by its content, every word inside it in order, as any button is. A row with neither has no name: a development warning says so |
| `disabled` | `boolean` | the pointer is the plain arrow; `cursor="not-allowed"` says a choice that is taken instead (web) |
| `pressed` | `boolean` | makes the row a toggle: `aria-pressed` on the web; native adds `aria-selected`, the state React Native reads; unset, a plain button. Draw "on" yourself (`outline`, `bg`) |
| `current` | `boolean` | the row whose detail is open beside the list: `aria-current="true"` on the web, the selected state (`aria-selected`) on native; not a toggle, which is `pressed`. Draw it yourself (`bg="selected"`, `borderColor`) |
| `role`, `checked` | `'radio'`, `boolean` | the row is one choice of a group where one is chosen: `role="radio"` with `aria-checked` on both renderers (unset is not chosen). Put the rows in a named `radiogroup`. Each row is its own tab stop: the arrow keys do not move between the rows, and a roving focus is the caller's. `checked` is read only with the role, and a radio reads no `pressed`. Draw the chosen one yourself |
| `plain` | `boolean` | keeps the caller's look in every state: no hover wash (no pressed wash on native) and no row ring or corner under the keyboard focus, so a card keeps its radius and ground |
| `focusRing` | `{ width, color?, offset? }` | `Box`'s keyboard ring, in place of the row's own (web) |
| `data-*` | | on the button, to mark it for a script (web; native drops them). Any other attribute outside this table is dropped |
| every `Box` layout prop | | `p`, `gap`, `direction`, `align`, `bordered`, `position`, `shadow`… (not `scroll`, `maxHeight` or `position="sticky"`, and not `controlsScrollMargin`, `transition`, `bgFade`, a `soft-*` ground or the `on-sunken` edge, which are `Box`'s) |

The web is a `<button type="button">` with the button's own border, padding,
ground and font reset, a hover wash (`action.hover`) where there is a pointer
and a 2px primary ring for the keyboard. Put nothing interactive inside: a
button cannot hold another control. Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).

A row whose words already say what the press does needs no `aria-label`: a
screen reader reads its content as the name.

```tsx
<RowButton onClick={() => open(table)} direction="row" gap={1} p={1.5}>
  <Text weight="bold">{table.name}</Text>
  <Text color="secondary">{table.state}</Text>
</RowButton>
```

A card that toggles keeps its own look with `plain`, and draws its states
with `Box`'s rings:

```tsx
<RowButton aria-label={item.name} pressed={on} onClick={toggle} plain
  bg="paper" radius={14} p={2} outline={on ? { width: 2 } : undefined} focusRing={{ width: 3 }}>
  <Text weight="bold">{item.name}</Text>
</RowButton>
```

One choice of a group is a radio. The group is a `Box` with the role and a name;
each row is its own tab stop, and the press chooses it. The arrow keys do not
move between the rows: a group that is one tab stop, with a focus that roves on
the arrows, is the caller's to build. The `offset` keeps the focus ring apart
from the chosen one's:

```tsx
<Box role="radiogroup" aria-label="Size" gap={1.5}>
  {sizes.map((size) => (
    <RowButton key={size.id} role="radio" checked={size.id === chosen} onClick={() => choose(size.id)} plain
      bg="paper" radius={14} p={2} outline={size.id === chosen ? { width: 2 } : undefined} focusRing={{ width: 3, offset: 4 }}>
      <Text weight="bold">{size.name}</Text>
    </RowButton>
  ))}
</Box>
```

`cover` makes a whole card one target while the button holds only its heading:
the press reaches every edge of the positioned box around the row, and what
comes after the row stays its sibling (a stepper, whose steps are buttons,
cannot sit inside one). `aria-describedby` gives back the sentence that an
`aria-label` replaces:

```tsx
<Box position="relative" bordered radius="md" p={1.25}>
  <RowButton cover plain aria-label="Open parcel 12" aria-describedby="note" onClick={open}>
    <Text weight="semibold">Parcel 12</Text>
    <Text id="note">Leaves the warehouse today</Text>
  </RowButton>
  <Box inert opacity={1} aria-hidden><Stepper dense size="xs" clickable={false} steps={steps} activeId="packing" /></Box>
</Box>
```

`hover="ink"` is for a row that is a lone icon: the icon (`color="inherit"`)
turns primary under the pointer, with no wash. `inline` keeps it on the line of
the words around it (web; give it `width="auto"`).
