# HtmlFrame

One whole HTML document, shown and nothing more: the e-mail a template will
send, a page about to be printed. Same props on the web and on React Native.

```tsx
import { HtmlFrame } from '@12-apps/ui/media/HtmlFrame';

<HtmlFrame html={email.html} title={`Preview: ${email.subject}`} height={640} />
```

| prop | type | notes |
|---|---|---|
| `html` | `string` | the whole document, `<!doctype html>` to `</html>` |
| `title` | `string` | required: the frame's accessible name |
| `width` | `number` `'50%'` `'px(390)'` | default `'100%'`; a number is design px, as `Box`'s `width` |
| `maxWidth` | `number` `'100%'` `'px(390)'` | none by default; `'100%'` keeps a fixed `width` inside a narrower parent |
| `height` | `number` `'50%'` `'px(760)'` | required; a longer document scrolls inside. A percentage needs a parent with a height of its own |
| `testID` / `dataTestId` / `data-testid` | `string` | default `html-frame` |

## What it guarantees

- **The document is inert.** Its scripts never run, and it cannot reach the
  screen around it. The web is an `<iframe>` with an empty `sandbox`; native is
  a `react-native-webview` with scripts off.
- **A link opens nothing outside the frame.** On native every link is refused:
  `http`, `mailto:`, `tel:` and new-window ones. On the web a new-window link
  opens nothing; a plain one may still load inside the frame. That includes a
  link to a place in the same document (`<a href="#terms">`): its address is
  taken from the page around the frame, so it replaces the document with that
  page.
- **White ground, no border, light and night.** Such a document is written for
  white paper. Want an edge? Put it in a `Box bordered`. The exception is a
  document that goes dark itself: one with its own dark colours, or, on the
  web, one that declares `color-scheme: dark`, or `light dark` on a system set
  to dark. The browser then draws its own dark ground, but a text colour the
  document sets itself stays: dark text on that ground cannot be read. A
  document that sets its text colour sets its ground too, or declares
  `color-scheme: light`.

## What to know

- **`px(N)` is that very px at any text size.** A plain number is design px, in
  rem on the web, so it grows with the reader's browser text size. A document
  tried at the width of a phone must not: at a 20 px root, `width={390}` is
  488 px wide and may pass the document's own breakpoint. Write
  `width="px(390)"`. Native draws the same number in dp.
- **A fixed `width` is kept, even past the parent's edge,** with one exception:
  on the web, a row whose contents do not fit may shrink a frame placed directly
  in it (390 px in an 800 px row beside a long text draws 300). Where the parent can be narrower, as on a
  phone, add `maxWidth="100%"`: the frame is then as wide as
  the parent and the document lays itself out in that. Use it only where the
  parent has a width of its own. On the web, a percentage lets a `Box` that takes
  its width from the frame shrink to almost nothing beside a long text.
- **Keyboard scroll, on the web.** A long document with no link in it does not
  scroll by keyboard until it is clicked: Tab does not stop in it.

It is not for a page at an address, for a video (`media/VideoEmbed`), or for
text of your own screen. Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).
