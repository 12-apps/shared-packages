# BoxInput

The layout `Box` as an `<input>` of any `type`: every `Box` prop, an input's
own attributes and events, and a ref to the input. Nothing is reset, no label
and no look is added, so it draws exactly what `<Box component="input">` draws.

```tsx
import { BoxInput } from '@12-apps/ui/layout/BoxInput';

<BoxInput type="file" accept="image/*" aria-label="Photo" onChange={(event) => upload(event.target.files)} />
<BoxInput inputMode="numeric" aria-label="Code" value={code} onChange={(event) => setCode(event.target.value)} p={1} bordered radius="md" />
```

| prop | type | notes |
|---|---|---|
| every `Box` prop | | `width` and `height` are the box's size; `sx` on the web |
| `type` | any `<input>` type | on native, only text: `text`, `search`, `email`, `tel`, `url`, `number`, `password` |
| `value`, `onChange`, `accept`, `inputMode`, `min`… | the `<input>`'s | an inline handler reads its event's type |
| `ref` | `HTMLInputElement` | |

The browser fixes a control's own ink and ground, black on white: a dark page
declares `color-scheme: dark`, or passes the colours in `sx`.

It holds no children. Name it with `aria-label` or a `<label>`. A labelled text
field is `Input`; a slider, a checkbox and a radio group have their own
components. Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).
