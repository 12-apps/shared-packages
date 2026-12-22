# Slider on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The thumbs sit on the rail and the marks on its middle, and the value bubble is filled with the accent and its words take the ink that reads on it. On the web a thumb hangs below the rail, a range's second thumb a further line down, the marks above it, and a bubble without `gradient` is white on nothing. The native half draws what the web's style means; fixing the web is a web change.
- `showValue` on a slider with no `value` reads the slider's own value in the header, where the web's header stays at `min` while the thumb moves.
- A header label that is one unbroken word of about 28 letters can still push a long value past the edge of a 320px screen in a browser, where a word does not break.
- `orientation="vertical"` draws a slider as tall as `style.height`, with its rail along the whole of it; the web's own rail height leaves it a dot.
- `gradient` paints the first stop of its 135° fill flat on the track, the thumb, the marks and the bubble, and the thumb keeps no ring: React Native core has no gradient fill.
- `glow` is a static shadow on the track, the thumb and the marks, and `glass` keeps the web's washes and borders without its 20px and 10px backdrop blurs: React Native has no backdrop filter.
- Hover has no touch equivalent, so the thumb grows and takes its halo while it is dragged or focused, never under a pointer. The bubble shows then too. Neither is animated, and nor is the track.
- `thumbIcon`, `loading`, `ripple` and `pulse` are accepted and draw nothing, because the web draws nothing for them either.
- A tap on the rail moves the thumb when the finger lifts, not when it lands: the touch may still turn out to be a scroll of the page around the slider. A drag is claimed once it has moved 4dp along the rail, and is kept until the finger lifts; a touch that sets off across the rail stays with the scroll until it lifts. On a page that has nothing to scroll no one takes that touch, so when it lifts off a thumb it counts as a tap and sets the value where it landed.
- A tap within a thumb's 44dp square changes nothing, so the value cannot be nudged by a tap beside the disc; drag it, or tap further off.
- A form reads no hidden `<input>`: `name` is on the event `onChange` and `onChangeCommitted` get, and nowhere else. That event is `{ target: { value, name } }` and not a DOM event.
- `sx`, `classes`, `className`, `component`, `components`, `componentsProps`, `slots`, `slotProps`, `tabIndex`, `autoFocus` and the pointer and mouse handlers of MUI's props are not in the native types. `style` is, on the slider's area, and `isRtl` is not: the native slider always runs left to right.
- The keyboard reaches a thumb only through react-native-web, with the web's keys: the arrows, `Page Up` and `Page Down`, `Home` and `End`. On a device a screen reader moves it with its adjust gesture, one step at a time.
- When a step takes one end of a range past the other and the host refuses it, the focus stays on the thumb it was on; the web moves it to the other thumb. A host that takes longer than a second to answer looks the same as one that refuses, so a key pressed after that second moves the end that has the focus.
- A mark's words wrap at 64dp or at the distance to the next mark, whichever is wider, where the web keeps them on one line. Labelled marks closer than 64dp overlap, as they do on the web. Words under the first and the last mark may reach past the slider's own edge, and a parent that clips cuts them there.
- The value bubble grows sideways with its text, on one line, and moves in at the ends to stay over the slider; the web's teardrop keeps its size and the text runs out of it.
