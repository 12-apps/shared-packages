# Image on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- A device picture has no natural size before it loads. With neither `width` nor `aspectRatio`, native fills its parent's width, where the web takes the picture's own width.
- There is no `loading="lazy"`: React Native loads the picture when the component mounts.
- `fit="none"` is `resizeMode="center"`: it centres the picture at its own size but scales it DOWN when it is larger than the box, where CSS `object-fit: none` crops it.
- Under `maxWidth` / `maxHeight` the picture's own size is asked with `Image.getSize`; until it answers, or when the picture cannot be read, the box is the limits themselves, where the web draws nothing until the picture loads.
- `loading` and `inline` are web-only: a device loads on mount and lays a picture out as a box.
