# BoxLink

The layout `Box` as an `<a>`: every `Box` prop, an anchor's own attributes and
events, and a ref to the anchor. Nothing is reset and no look is added, so it
draws exactly what `<Box component="a">` draws.

```tsx
import { BoxLink } from '@12-apps/ui/layout/BoxLink';

<BoxLink to={`/orders/${id}`} state={{ from: 'board' }} p={2} radius="md" bordered focusRing={{ width: 2 }}>
  <Text>Order {id}</Text>
</BoxLink>
<BoxLink to={{ search: 'tab=paid' }}>Paid</BoxLink>
<BoxLink href="https://example.com/help" target="_blank" rel="noopener noreferrer">Help</BoxLink>
```

| prop | type | notes |
|---|---|---|
| every `Box` prop | | `p`, `gap`, `direction`, `bg`, `bordered`, `focusRing`… |
| `to` | `string \| { pathname?, search?, hash? }` | a screen of the host, through its router |
| `replace` | `boolean` | with `to`. Left out, only a link to the current address replaces the entry |
| `state` | `unknown` | with `to` |
| `href` | `string \| undefined` | a plain anchor. `to` or `href`, never both |
| `underline` | `'none' \| 'hover' \| 'always' \| 'soft'` | the line under its text. `soft` is the brand's colour at 40%, and the words' ink under the pointer. Left out, the browser's own, which underlines |
| `target`, `rel`, `title`, `aria-*`, `onClick`… | the `<a>`'s | an inline handler reads its event's type |
| `sx`, `className`, `style` | | for existing code only, see below |
| `ref` | `HTMLAnchorElement` | |

- `to` needs a `NavigationProvider` above it and throws its error without one;
  `href` needs none.
- `to` renders a real `href`, the one react-router's `Link` renders. A plain
  left click goes to the router. A modified click, or a `target` other than
  `_self`, stays the browser's.
- `onClick` runs first; `event.preventDefault()` in it stops the move.
- A `to` that leaves the app (`https://…`, `javascript:…`, `//host`) renders an
  anchor with no `href`, whose click does nothing. An `href` is written as it
  is given, so never build one from data you do not trust. `href={undefined}` is
  an anchor that goes nowhere, whose `onClick` still runs.
- It is the `component` of a `Button` too:
  `<Button component={BoxLink} to="/orders">Orders</Button>`. `Button` has an `href` of its own, so there the type does
  not refuse the pair, and `to` wins. Its `underline` is its own too, a boolean.
- A bare one is the browser's blue underlined text, on a dark page too. A `Text`
  inside writes its own ink, but the underline stays the browser's blue.
  `underline="none"` drops the line, `"hover"` draws it under a pointer alone,
  and the web's `color` (`"inherit"`, `"text.primary"`…) gives the anchor and its
  line an ink.
- In a notice, `color="inherit" underline="soft"` draws the words in the notice's
  ink with a lighter line. Both hold on native, where `color` takes `"inherit"`
  alone. A press that is not an address is `BoxButton appearance="link"`.
- `sx`, `className` and `style` are for existing code only. They go when their
  count is zero, and they never hold a colour. New code uses the `Box` props and
  `underline`; until they go, an `sx` still wins over both.
- `underline="none"` on a link inside a sentence leaves only its colour to tell
  it apart. Keep it for a card, a row or a chip.

A link with the house look is `Link`. Native: see
[NATIVE-NOTES.md](./NATIVE-NOTES.md).
