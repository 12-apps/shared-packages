# BoxImage

The layout `Box` as an `<img>`: every `Box` prop, an image's own attributes and
events, and a ref to the image. Nothing is reset: no lazy loading, no
`object-fit`, so it draws exactly what `<Box component="img">` draws.

```tsx
import { BoxImage } from '@12-apps/ui/layout/BoxImage';

<BoxImage src={logo} alt="Pizzaria Bella" width={64} height={64} radius="lg" />
```

| prop | type | notes |
|---|---|---|
| every `Box` prop | | `width` and `height` are CSS sizes, not the attributes; `sx` on the web |
| `src`, `alt`, `loading`, `onError`, `draggable`… | the `<img>`'s | `alt=""` for a decorative picture |
| `ref` | `HTMLImageElement` | |

It holds no children. A picture fitted and cropped by props is `Image`.
Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).
