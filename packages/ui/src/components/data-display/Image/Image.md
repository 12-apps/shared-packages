# Image

A picture, drawn the same way on the web and on a device. A screen that runs on
both imports it instead of writing `<img>`.

```tsx
import { Image } from '@12-apps/ui/data-display/Image';

<Image src={product.photoUrl} alt={product.name} width={64} height={64} radius="md" />
```

| prop | |
|---|---|
| `src` | the picture's URL |
| `alt` | what it shows; `""` marks it decorative (hidden from screen readers) |
| `width`, `height` | the box in design px (rem through the theme's type scale on the web) |
| `aspectRatio` | width over height, when only one side is set |
| `fit` | `cover` (default), `contain`, `fill`, `none`, as CSS `object-fit` |
| `radius` | `none` (default), `sm` 4, `md` 8, `lg` 16 design px, `full` (a circle) |
| `onLoad`, `onError` | load and failure callbacks |
| `dataTestId` | default `image` |

The web draws an `<img loading="lazy" decoding="async">` with `max-width: 100%`.
Native draws `react-native`'s `Image` with a `{ uri }` source; `fit` maps to
`resizeMode` (`fill` is `stretch`, `none` is `center`).

A device picture has no natural size before it loads, so on native a box with
neither `width` nor `aspectRatio` fills its parent's width: set a size or a
ratio.

For skeletons, fallbacks and fade-in on the web, `LazyImage` remains; it is
web-only.
