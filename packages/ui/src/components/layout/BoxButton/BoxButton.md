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
| `hover` | `'shade'` | the whole button is dimmed under the pointer, whatever its ground: `filter: brightness(0.97)` by day and `brightness(1.15)` by night, only where a pointer hovers (`@media (hover: hover)`) and never when `disabled`; it comes before the caller's `sx`, which still wins. None by default; native draws nothing |
| `appearance` | `'link'` | words in a sentence or a notice that press: the browser's own button taken off, the type and ink of what is around, `BoxLink`'s `soft` line. An address is a `BoxLink` |
| `ref` | `HTMLButtonElement` | |

The shade scales the ink and the ground together: in the default theme the
body ink on `raised` and `Text color="success" ink="onTint"` on
`soft-success` stay over 4.5:1 under it, light and dark
(`Box.soft-ground.contrast.test.ts`).

A bare one is the browser's grey button: on a dark page declare
`color-scheme: dark`, or set its `bg`. It has the browser's 2px border too: `bordered borderWidth={0}` takes it
off. Not a `transparent` one, which a browser in forced colours draws.

A button with a look of its own is `Button`; a list row that is one button,
with its chrome reset, is `RowButton`. Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).
