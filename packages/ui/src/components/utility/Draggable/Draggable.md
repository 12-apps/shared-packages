# Draggable

A box held over the page that a person can drag. A press that travels is a
drag: the box follows the pointer or the finger, kept inside the screen, and
`onDrop` says where it was let go. A press that does not travel is a tap, and
reaches whatever was pressed inside.

It is only a place. It draws nothing but its children, and it has no role, no
name and no tab stop: the button inside keeps its own name, focus ring and
keyboard. With `onPress` the box is itself that button: see
[One control](#one-control).

```tsx
import { useState } from 'react';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { Draggable, type DraggableDrop, type DraggableSpot } from '@12-apps/ui/utility/Draggable';

const EDGE = 8;
const ROUND = { width: 64, height: 64 };

function spotOf({ left, top, width, height, screen }: DraggableDrop): DraggableSpot {
  const across = screen.width - width;
  const down = screen.height - height - 2 * EDGE;
  return { x: left < across ? left / across : 0, y: down > 0 ? (top - EDGE) / down : 0 };
}

export function HelpButton({ label, onOpen }: { label: string; onOpen: () => void }) {
  const [spot, setSpot] = useState<DraggableSpot>({ x: 1 });
  return (
    <Draggable
      spot={spot}
      size={ROUND}
      margin={EDGE}
      sideGap={EDGE}
      foot={EDGE}
      onDrop={(drop) => setSpot(spotOf(drop))}
      dataTestId="help"
    >
      <BoxButton aria-label={label} width="px(64)" height="px(64)" radius="full" bg="primary" onClick={onOpen} />
    </Draggable>
  );
}
```

This box stays exactly where it was let go, because `margin`, `sideGap` and
`foot` are one length. A drag is held by `margin` alone: with a larger `foot`, a
box let go lower than that goes back up to it.

The host keeps the spot: the piece goes back to `spot` when it is let go, so a
host that wants it to stay, to snap to a side or to be stored decides it in
`onDrop`. With no `onDrop` the box cannot be dragged.

## Props

Lengths are the screen's own px (dp on a device): they do not follow the type
scale, because a pointer is measured in them.

| prop | type | default | |
|---|---|---|---|
| `children` | `ReactNode \| (state) => ReactNode` | | What is dragged. The function form gets `{ dragging }`. |
| `spot` | `{ x: number \| 'center'; y?: number }` | | Where it rests, as shares of the screen from 0 to 1; one that is not a number counts as 0. At an `x` of 0 or 1 that edge holds the box. Without `y` it stands `foot` off the bottom. |
| `size` | `{ width, height }` | | Its size at rest, for the sums that place it. It does not size the children. |
| `onDrop` | `(drop) => void` | | Where it was let go: `left`, `top`, `width`, `height` and the `screen` then. |
| `foot` | `number \| string` | `0` | How far off the bottom it stands, and the lowest a `y` may put it. The web also takes a CSS length. |
| `margin` | `number` | `0` | The least room kept to the screen's edges, dragged or placed by `y`. |
| `sideGap` | `number \| { xs, sm }` | `0` | The room to the edge that holds it. |
| `draggedSize` | `{ width, height }` | | The size drawn while dragged, when it is another one; centred on the box that was pressed. |
| `zIndex` | `number` | the theme's `drawer` | How high it is drawn. |
| `pressThrough` | `boolean` | `false` | A press between or around the controls inside goes to the page under the box. |
| `direction` | `'row' \| 'row-reverse'` | `'row'` | The order the children are laid out in. |
| `gap` | `number` | `0` | The room between the children. |
| `lifted` | `boolean` | `false` | Casts a shadow of the children's own shape while dragged. |
| `dataTestId` | `string` | | On the box. Any other `data-*` attribute goes there too. |
| `onPress` | `() => void` | | Makes the box itself one button, pressed by a tap, a click or a key. |
| `aria-label` | `string` | | With `onPress`: the button's name. |
| `aria-expanded` | `boolean` | | With `onPress`: whether what it opens is open. |
| `look` | `DraggableLook \| (state) => DraggableLook` | | With `onPress`: how the button is drawn. The function form gets `{ dragging }`. |

## One control

When the thing that is dragged is a single button, give the `Draggable`
`onPress` and it is that button: one element on the web, one `Pressable` on a
device. `look` takes the size and the look of a `Box` (`bg`, `radius`,
`corners`, `shadow`, `focusRing`, `text`…) and the `data-*` that go with them.
What the button shows goes in the children, which hold no other control. The
end of a drag never presses it, and the tap right after one does.

```tsx
<Draggable
  spot={{ x: 1, y: 0.5 }}
  size={{ width: 40, height: 80 }}
  draggedSize={{ width: 44, height: 44 }}
  onDrop={keep}
  onPress={open}
  aria-label="Show the button"
  aria-expanded={false}
  look={({ dragging }) => (dragging ? { width: 'px(44)', height: 'px(44)', radius: 'full', bg: 'primary' } : { width: 'px(40)', height: 'px(80)', bg: 'primary' })}
>
  <Text color="primary" ink="onFill">3</Text>
</Draggable>
```

`pressThrough` says nothing here: there is nothing between the controls.

## Tap or drag

A pointer that travels 6px in a straight line (4dp on a device) is a drag.
The click a drag ends with is swallowed, so the button that was held is not
pressed. The next press is heard at once, and so is a key. A quick flick that
leaves a small box before one move was seen over it still drags it. A second
finger, a secondary mouse button and a cancelled pointer never do.

A link or an image inside is dragged with the box, not by the browser. Write a
popover or a menu beside the box, never inside it: a press in one drags the box,
wherever it is drawn. A finger on a list inside moves the box, and does not
scroll the list; a list that must scroll stops `pointerdown`.

The drop is the corner of the box as it was pressed, even when `draggedSize`
draws another one. A box larger than the screen keeps its top left in sight.

## Motion and keyboard

Nothing is animated, so there is nothing to turn off for reduced motion: the
box is where the pointer is. A drag has no keyboard equal here. When where the
box stands matters to a person who uses a keyboard, give them another control
that changes `spot`.

## Web

`position: fixed`, drawn where it is written, with no portal: an ancestor with
a `transform`, a `filter` or a container query holds it instead of the screen.
`x` is physical in every reading direction. The height follows the dynamic
viewport, as a phone browser's bars come and go. A handler inside that stops
`pointerdown` keeps its own presses from starting a drag.

## React Native

The same import path and props. Write it in the screen's root view, beside the
`ScrollView`, never inside it. The gaps are listed in `NATIVE-NOTES.md`.
