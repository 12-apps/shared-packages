# useReveal

`revealBlock` and `followBlock` of `@12-apps/ui/utils`, for a screen drawn on
both renderers: scroll only as much as a block needs to be read whole.

```tsx
import { useReveal } from '@12-apps/ui/layout/useReveal';

const { revealBlock, followBlock } = useReveal();
const step = React.useRef(null);

React.useEffect(() => followBlock(step.current, { bottomInset: barHeight }), [followBlock, barHeight]);

<Box ref={step}>...</Box>
```

| | |
|---|---|
| `revealBlock(block, options?)` | Scrolls once. A block already whole in view does not move the page. |
| `followBlock(block, options?)` | The same now, and again as the block, or one in `watch`, changes size while it settles (`settleMs`, 2 s). Answers a function that stops it. |
| `topInset`, `bottomInset` | What a pinned bar covers: a number, or a function read at each reveal. |
| `gap` | Room left between the block and the edge. Default 12. |

- Web: the same two functions the package exports from `utils`, in the nearest
  scrolling ancestor or the page.
- Native: the library's scrollers around the caller (`Screen`, `AppFrame.Main`,
  `ScrollArea`, `Box scroll`, the body of a `Dialog` or a `Drawer`...). Call the
  hook in a component drawn inside the scroller, not in the one that draws it.
- Smooth, unless the reader asked for less motion.

To leave a reader who has moved on where they are, ask
[`useScrolledSinceTap`](../useScrolledSinceTap/useScrolledSinceTap.md) first.
