# BoxForm

The layout `Box` as a `<form>`: every `Box` and `Stack` prop, a form's own
attributes and events, and a ref to the form. Nothing is reset and no look is
added, so it draws exactly what `<Box component="form">` draws.

```tsx
import { BoxForm } from '@12-apps/ui/layout/BoxForm';

<BoxForm noValidate gap={2} onSubmit={(event) => { event.preventDefault(); save(); }}>
  <Input label="Name" … />
  <BoxButton type="submit">Save</BoxButton>
</BoxForm>
```

| prop | type | notes |
|---|---|---|
| every `Box` prop | | with a `gap` or a `direction` it is a flex column, as `Stack`; with neither, a plain block. `sx` on the web |
| `divider` | `ReactNode` | drawn between the children, as `Stack`'s |
| `onSubmit`, `noValidate`, `aria-label`, `onKeyDown`… | the `<form>`'s | the browser submits: call `event.preventDefault()` |
| `onSend` | `() => void` | runs when the form is sent, by a submit `Button` or `BoxButton` or by Enter in an `Input`, on the web and on a device; the page never leaves, and there is no event to handle |
| `ref` | `HTMLFormElement` | |

A screen drawn on both renderers uses `onSend`: a device has no form of its own,
and `onSubmit` alone is run there by a `BoxButton` only. Given both, `onSubmit`
runs first whatever sends the form, and its `event.preventDefault()` stops
`onSend`. Turn the submit button off while the form sends: a double tap sends
it twice.

```tsx
<BoxForm gap={2} onSend={save}>
  <Input label="E-mail" … />
  <Button type="submit" disabled={email === ''}>Save</Button>
</BoxForm>
```

Fields with labels, errors and a submit state of their own are `Form`.
Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).
