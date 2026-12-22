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
| `ref` | `HTMLFormElement` | |

Fields with labels, errors and a submit state of their own are `Form`.
Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).
