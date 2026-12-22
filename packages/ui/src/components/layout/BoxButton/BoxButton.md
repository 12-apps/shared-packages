# BoxButton

The layout `Box` as a `<button>`: every `Box` prop, a button's own attributes
and events, and a ref to the button. Nothing is reset and no look is added, so
it draws exactly what `<Box component="button">` draws.

```tsx
import { BoxButton } from '@12-apps/ui/layout/BoxButton';

<BoxButton type="button" aria-pressed={on} onClick={toggle} px={2} py={1} radius="md" bordered focusRing={{ width: 2 }}>
  <Text>Monday</Text>
</BoxButton>
```

| prop | type | notes |
|---|---|---|
| every `Box` prop | | `p`, `gap`, `direction`, `bg`, `bordered`, `focusRing`…; `sx` on the web |
| `type` | `'button' \| 'submit' \| 'reset'` | none is `submit`, as in HTML: inside a form write `button` for a press that sends nothing |
| `onClick`, `disabled`, `aria-*`, `title`, `onKeyDown`… | the `<button>`'s | an inline handler reads its event's type |
| `ref` | `HTMLButtonElement` | |

A bare one is the browser's grey button: on a dark page declare
`color-scheme: dark`, or set its `bg`.

A button with a look of its own is `Button`; a list row that is one button,
with its chrome reset, is `RowButton`. Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).
