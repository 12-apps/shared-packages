# Drawing

An SVG document drawn from its text, on the web and on a device: a floor plan, a
label layout, a diagram or a signature the host holds as a string. For a QR code
use [QRCode](../QRCode/QRCode.md), for a named icon
[Icon](../../../icons/Icon.md), and for a picture behind a URL
[Image](../Image/Image.md).

```tsx
import { Drawing } from '@12-apps/ui/data-display/Drawing';

<Drawing svg={plan.svg} width={320} height={200} label="Planta do salão" />
```

| prop | type | what it does |
|---|---|---|
| `svg` | `string` | The document's text, from `<svg` to `</svg>`. An XML prolog, DOCTYPE or comment around it is ignored. |
| `width`, `height` | `number` | The box in px. The document's `viewBox` scales into it, keeping its proportions (`preserveAspectRatio`). |
| `label` | `string` | The accessible name. Without it the drawing is decorative and hidden from assistive technology. |
| `dataTestId` | `string` | Test id of the box, `drawing` by default. |

## How each renderer draws it

- **Web:** an `<img>` with a `data:image/svg+xml` URL. The document never enters
  the page's DOM, no script or event handler in it runs, and it loads nothing
  from outside itself.
- **Device:** `react-native-svg`'s `SvgXml` (a peer dependency).

## Writing a document that looks the same on both

- **Give the root a `viewBox`.** It is what scales; without one the shapes keep
  their own coordinates whatever the box.
- **Colours belong to the document.** It does not follow the theme. `currentColor`
  is black unless the root sets `color`, so give a drawing for a dark surface its
  own colours or its own background.
- `xmlns` (and `xmlns:xlink`) may be left out; both are added.
- Text may hold `#`, `%`, quotes, accents, emoji and line breaks. Write a
  character itself, not an entity: a device does not decode `&amp;` or `&#231;`.
  A literal `<` or `&` in text therefore cannot be written for both.
- Use presentation attributes (`fill="…"`), not a `<style>` block: a device does
  not apply one.

## Text that is not a drawing

Empty text, text whose root is not `<svg>`, or a document cut before `</svg>`
draws nothing: the box stays at its size and the screen around it is unaffected.
XML that is broken inside the root (a mismatched tag) is refused by the browser,
which leaves the box empty; a device's parser is lenient and may draw the shapes
it could read.
