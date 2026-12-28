# Drawing

An SVG document drawn from its text, on the web and on a device: a floor plan, a
label layout, a diagram or a signature the host holds as a string. For a QR code
use [QRCode](../QRCode/QRCode.md), for a named icon
[Icon](../../../icons/Icon.md), and for a picture behind a URL
[Image](../Image/Image.md).

```tsx
import { Drawing } from '@12-apps/ui/data-display/Drawing';

<Drawing svg={plan.svg} width={320} height={200} label="Planta do salão" />;
```

| prop              | type     | what it does                                                                                                                                                                       |
| ----------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `svg`             | `string` | The document's text, from `<svg` to `</svg>`. An XML prolog, DOCTYPE or comment around it is ignored, except that the DOCTYPE's plain-text entities are written into the document. |
| `width`, `height` | `number` | The box in px. The document's `viewBox` scales into it, keeping its proportions (`preserveAspectRatio`).                                                                           |
| `label`           | `string` | The accessible name. Without it the drawing is decorative and hidden from assistive technology.                                                                                    |
| `dataTestId`      | `string` | Test id of the box, `drawing` by default.                                                                                                                                          |

## How each renderer draws it

- **Web:** an `<img>` with a `data:image/svg+xml` URL. The document never enters
  the page's DOM, no script or event handler in it runs, and it loads nothing
  from outside itself.
- **Device:** `react-native-svg` (a peer dependency): its `parse`, then
  `SvgAst`.

## Writing a document that looks the same on both

- **Give the root a `viewBox`.** It is what scales. A root with no `viewBox` and
  an absolute `width` and `height` (a number, or `px`, `pt`, `pc`, `in`, `cm`,
  `mm`, `q`) gets the one those imply. Without either, the two renderers can
  differ: the browser may stretch a root sized in other units, or on one side
  only, to the box, and a device does not scale it.
- **Colours belong to the document.** It does not follow the theme. `currentColor`
  is black unless the root sets `color`, so give a drawing for a dark surface its
  own colours or its own background.
- `xmlns` (and `xmlns:xlink`) may be left out; both are added.
- Text may hold `#`, `%`, quotes, accents, emoji and line breaks. Write a
  character itself, not an entity: a device does not decode `&amp;` or `&#231;`.
  A literal `<` or `&` in text therefore cannot be written for both.
- Entities a DOCTYPE declares (some editors export colours and namespaces that
  way) are written out on both. An entity whose text holds `&` or `<` (other
  than in a comment), or more than 1024 characters, is not, nor is anything once
  a document has grown by a million characters. A name declared again keeps its
  first declaration, also when that one is not written out.
- White space in a `<text>` is drawn on both: line breaks and indentation
  collapse to one space, with none at the start or the end. Under
  `xml:space="preserve"` on a `<text>` or inside one (not on an element around
  it) every one is drawn, and the white space after such a run
  is collapsed as after a letter (a device is handed a run with letters as
  written, line breaks included). The CSS `white-space` property is not read on a
  device.
- A property an element's `style` declares, written as CSS does (`font-size`),
  wins over its attribute only for a plain value: a number or `px`, a colour, a
  keyword, and in `opacity`, `fill-opacity`, `stroke-opacity` and `stop-opacity`
  a `%`. It holds where a device reads the property from a `style` and a browser
  applies it to that element (fill, stroke, opacities, fill and clip rules,
  `vector-effect`, `display`, `transform`, a text's font and placement, and a
  stop's colour). Only the last declaration can win. The attribute is kept, as on
  a device before, when:
  - the value is a `url()` or a context paint (`context-fill`), a size in `em`,
    `ex`, `rem`, `%`, `pt`, `pc`, `mm`, `cm`, `in` or `q`, `smaller`, `larger`
    or a size keyword such as `medium`: a device reads none of them as CSS does;
  - the value is a list of fonts (`Inter, sans-serif`): a device is handed only
    the first, and nothing tells whether it has that font. This holds also where
    the app bundles it, so name one font there;
  - the property is also set through a shorthand such as `font` or `all`, or in
    another letter case, or one of several declarations is `!important`;
  - the `style` holds another property that may change what is drawn, such as
    `transform-origin`, `direction`, `visibility`, `mask-image` or one this
    reader does not know;
  - the `style` holds `&` (any entity), a comment, an escape, a `;` inside
    quotes, a `[`, `]`, `{` or `}` outside quotes, or a space CSS does not know
    (a non-breaking one);
  - for `transform`, the element has a `transform-origin` or `transform-box`
    attribute;
  - the document has a `<style>` element; for `display`, it writes `visibility`
    anywhere; for `text-anchor`, `direction`, `writing-mode`, `unicode-bidi` or
    `dir`; for a text's font and placement, `writing-mode`, `xml:space` or a
    `font` attribute anywhere;
  - `text-anchor` is on a `<tspan>`.

  In `transform` the values read are `none`, `matrix(a,b,c,d,e,f)`, `scale(n)` or
  `scale(n, n)` with commas, and a `translate`, `rotate`, `skewX` or `skewY` of
  `0`.

- With no attribute beside it, a declaration is the library's to read: the last
  one written, with `!important` stripped only where this reader takes the value
  and nothing above puts it in doubt (on a `url()` or a context paint it stays,
  and a device does not paint it). A fill, a stroke or a stop colour is the
  exception: the last value the device can paint is drawn, and with none it
  paints nothing there (a stop is skipped), also where a browser paints a colour.
  No earlier colour stands in for a later `inherit`, `initial`, `unset`,
  `revert`, `none` or `currentColor`, which a browser applies, nor for one that
  paints nothing: `var(--x)`, `var(--x, none)`, `url(#a) none` or a colour with
  a zero after its `/`. And no earlier `url()` or context paint stands in for
  any later value, nor does a colour before it: only as the last one is it drawn.
- Where an attribute and the `style` both give a size or a position (`width`,
  `height`, `r`, `cx`, `x`, `x1`, `d`, `points`…) or a flood colour, a device
  takes the attribute.
- Use presentation attributes (`fill="…"`), not a `<style>` block: a device does
  not apply one.

## Text that is not a drawing

Empty text, text whose root is not `<svg>`, or a document cut before `</svg>`
draws nothing: the box stays at its size and the screen around it is unaffected.
XML that is broken inside the root (a mismatched tag) is refused by the browser,
which leaves the box empty; a device's parser is lenient and may draw the shapes
it could read.

`react-native-svg` parses some attributes in native code that does not catch its
own errors, so on a device the drawing is checked first: a path (`d`, `points`)
is cut at its first error, as a browser draws it, and a value the device cannot
read (a length, a font or text keyword) is left out.
