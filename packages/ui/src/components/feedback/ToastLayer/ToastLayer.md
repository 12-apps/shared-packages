# ToastLayer

The pieces a toast queue is drawn with. They hold no queue, no timer and no
words: `@12-apps/notifications/toast/react` composes them into a host. For a
ready toast use `Toast` or `Sonner`.

```tsx
import { ToastCard, ToastFrame, ToastLane, ToastLayer, ToastNote } from '@12-apps/ui/feedback/ToastLayer';

<ToastLayer edge="bottom" offset={56} testId="toasts">
  <ToastLane>
    {shown.map((toast) => (
      <ToastFrame key={toast.id} role="status" onPause={pause} onResume={resume}>
        <ToastCard
          message={toast.message}
          severity="success"
          actions={[{ label: 'Desfazer' }]}
          dismissible
          dismissLabel="Fechar aviso"
          onAction={undo}
          onClose={close}
        />
      </ToastFrame>
    ))}
  </ToastLane>
  <ToastNote>+2 avisos</ToastNote>
</ToastLayer>
```

| piece | what it is |
|---|---|
| `ToastLayer` | the place over the page: centred, 600 wide at most, 12 clear of every edge and of the safe area. Clicks and touches outside a card go through it |
| `ToastSlot` / `ToastSlotContent` | the part of the top column others draw into, from anywhere in the tree |
| `ToastLane` | one queue's toasts, stacked |
| `ToastFrame` | one toast: its role, its live region, and `onPause`/`onResume` while a pointer, a finger or the focus is on it |
| `ToastCard` | the card: glyph or spinner, an optional lead, the sentence, the actions and the close button |
| `ToastNote` | the quiet line under a queue |
| `ToastSurface` | the inverse frame alone, for a body of your own |
| `InverseTheme` | the inverse palette for whatever is inside |

| prop | on | type | notes |
|---|---|---|---|
| `edge` | `ToastLayer` | `top` `bottom` | `top` by default |
| `offset` | `ToastLayer` | number or CSS length | with `edge="bottom"`: the height of the host's bottom bar. A number is px on the web and dp on a device; a CSS length (not a percentage) is web only |
| `onReady` | `ToastSlot` | function | gets the handle on mount and `null` when the slot goes. Pass a stable function |
| `into` | `ToastSlotContent` | the handle | an `HTMLElement` on the web, opaque on a device |
| `role` / `live` | `ToastFrame` | | without `live`, an `alert` is assertive and anything else is polite |
| `severity` | `ToastCard` | `success` `info` `warning` `error` `neutral` `loading` | `loading` spins, `neutral` has no glyph |
| `title` | `ToastCard` | string | the bold lead, `title · message` |
| `testId` | `ToastCard` | string | `toast` by default; the parts are `<testId>-message`, `-action` and `-close`, and on a device `-words`, what scrolls |
| `alignSelf` | `ToastSurface` | `start` `center` `end` `stretch` `baseline` | where the card stands across its column, as on `Box`. Unset, it fills the column; any value but `stretch` leaves it as wide as its content |

- **Buttons stay 40 high** at every density: a finger does not shrink with the
  text. The glyph, the corner and the paddings do follow it.
- **A long message on a short screen scrolls in the card**, and the buttons stay
  on the screen under it. The sentence is given what the window has left once the
  safe areas, the bar, the paddings and one line per button are taken out, and
  never less than two lines. While it scrolls, and only then, it is a named group
  and a stop of the keyboard. The limit is of one card: several toasts together
  can still be taller than the screen.
- **A host may lower the web's top column** with a `top` of its own on
  `[data-ui-toast-column=""]`, under a notice. A card alone that no longer fits
  below it keeps its buttons on the screen and stands over the notice by what is
  missing; in a pile the newest stays whole and the oldest leaves the screen.
  Alone means that nothing else drawn stands beside it, however deep the host
  nests its cards. A browser with no `:has()` (Chrome before 105, Safari before
  15.4, Firefox before 121) holds the card by its top instead.
- **Inside the card every unfilled button is written in the card's ink**, by the
  theme (`InverseTheme`), whatever its `color`.
- **Reduced motion**: the card stands in place from its first frame.
- **A body of your own stands in `ToastSurface`**, which takes no styles:
  `alignSelf` places it, a `Box` inside pads it, and `InverseTheme` is the palette
  alone. Both renderers export the same pieces.
