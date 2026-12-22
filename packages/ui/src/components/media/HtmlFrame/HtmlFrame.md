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
| `width` | `number` `'50%'` | default `'100%'`; a number is design px, as `Box`'s `width` |
| `height` | `number` `'50%'` | required; a longer document scrolls inside. A percentage needs a parent with a height of its own |
| `testID` / `dataTestId` / `data-testid` | `string` | default `html-frame` |

## What it guarantees

- **The document is inert.** Its scripts never run, and it cannot reach the
  screen around it. The web is an `<iframe>` with an empty `sandbox`; native is
  a `react-native-webview` with scripts off.
- **A link opens nothing outside the frame.** On native every link is refused:
  `http`, `mailto:`, `tel:` and new-window ones. On the web a new-window link
  opens nothing; a plain one may still load inside the frame.
- **White ground, no border, light and night.** Such a document is written for
  white paper. Want an edge? Put it in a `Box bordered`.

It is not for a page at an address, for a video (`media/VideoEmbed`), or for
text of your own screen. Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).
