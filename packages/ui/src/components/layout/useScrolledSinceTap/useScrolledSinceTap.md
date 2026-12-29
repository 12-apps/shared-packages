# useScrolledSinceTap

Whether the reader has scrolled since their last tap or key press. An answer
that arrives a moment after the tap may be brought into view only while the
reader is still where the tap left them.

```tsx
import { useReveal } from '@12-apps/ui/layout/useReveal';
import { useScrolledSinceTap } from '@12-apps/ui/layout/useScrolledSinceTap';

const { revealBlock } = useReveal();
const scrolledSinceTap = useScrolledSinceTap();

if (!scrolledSinceTap()) revealBlock(answer.current);
```

It returns a stable function to ask at the moment of the reveal, and never
renders the caller again. `false` before the first tap.

- Web: one record for the document, kept from the import on. The window, or a
  scroller around what was tapped, more than a pixel from where it stood.
- Native: the reader's own drag of one of the library's vertical scrollers since
  the last touch in one of the library's roots or scrollers. See
  [NATIVE-NOTES.md](./NATIVE-NOTES.md).
