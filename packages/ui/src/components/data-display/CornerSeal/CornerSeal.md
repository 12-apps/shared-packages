# CornerSeal

A drawing pinned over the corner of what it marks (a card's top-left), tilted,
with a soft shadow, that pops in when it arrives live, fades when the caller
takes it away and hops off when what it marked is done. The seal never takes
clicks and never takes room: it is laid over its parent, which must be
positioned (`position="relative"` on the `Box`).

```tsx
import { CornerSeal } from '@12-apps/ui/data-display/CornerSeal';

<Box position="relative" container="mesa-card">
  <CornerSeal
    top={-22}
    left={-14}
    origin={{ x: 30, y: 90 }}
    narrow={{ width: 148, container: 'mesa-card', left: -8 }}
    phase={phase}
    entrance={arrivedLive}
    leaveMs={250}
    kind="called"
  >
    <BellDrawing />
  </CornerSeal>
</Box>
```

| prop | type | notes |
|---|---|---|
| `children` | node | the drawing; the seal's box is the drawing's |
| `top` / `left` | `number` | from the parent's edges in design px; negative hangs the seal over them |
| `narrow` | `{ width, container?, left }` | the left offset while the container is under `width` design px; `container` names an ancestor `Box`'s `container`, unset is the nearest one. The card's space, never the viewport's |
| `origin` | `{ x, y }` | the point the tilt turns about, in percent of the seal's box; the centre by default |
| `phase` | `shown` `leaving` `exiting` | `shown` by default. `leaving` fades and shrinks over `leaveMs`; `exiting` hops up and off to the right in 750 ms. Both end invisible and stay so: the caller unmounts the seal when its own timer ends |
| `entrance` | `boolean` | the drawing arrived live: `data-seal-motion="auto"` (else `none`), and the seal pops in on mount (800 ms, overshooting) |
| `popIn` | `boolean` | `true` by default; `false` keeps the seal still on `entrance`, for a drawing that animates its own arrival |
| `leaveMs` | `number` | the `leaving` duration; without it `leaving` does not move |
| `decorative` | `boolean` | `true` by default: hidden from assistive technology. `false` when the drawing carries a title that is part of the card's name |
| `kind` | `string` | written as `data-seal`, for tests and the drawing's own styles |
| `dataTestId` / `testID` | `string` | |

The tilt is -12 degrees and the shadow a 2px-down, 3px-blur drop shadow of the
theme's black at 25%: both are the seal's, not props.

- **Reduced motion**: a person who asked for less motion sees no pop-in, no
  fade and no hop. The seal stands in place until the caller unmounts it.
- **Data attributes**: `data-seal` (the `kind`), `data-seal-phase` (the phase),
  `data-seal-motion` (`auto` with `entrance`, else `none`). A drawing reads the
  last one to decide whether to draw itself in.
- Never the only carrier of the state: say it in words on the card.
