# usePageVisible

Whether the page (web) or the app (native) is on screen, on both renderers.

```tsx
import { usePageVisible } from '@12-apps/ui/layout/usePageVisible';

const visible = usePageVisible();
useOrders({ pollEvery: visible ? 5000 : false });
```

- Web: `document.visibilityState`, read again on `visibilitychange` and on a
  `pageshow` whose page came back from the browser's back-forward cache.
- Native: `AppState`. Only `background` is off screen.
- With no `document` (a server render) it reads `true`, the first render of a
  hydrated page included.

Use it to stop work nobody sees: a poll, a clock, a camera. It says nothing of
whether an element is scrolled into view.
