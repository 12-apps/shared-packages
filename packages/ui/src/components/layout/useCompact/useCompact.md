# useCompact

A portable breakpoint read: `true` while the window is narrower than `px`, on
both renderers.

```tsx
import { useCompact } from '@12-apps/ui/layout/useCompact';

const compact = useCompact(600); // true under 600px
{(!compact || current) && <Text>{label}</Text>}
```

- Web: `matchMedia('(max-width: 599.98px)')` (MUI's `breakpoints.down(600)`
  form), re-rendering when the window crosses it. With no `matchMedia` (a
  server render) it reads `false`.
- Native: `useWindowDimensions().width < 600`.

Use it to change what a screen draws at a width, never to size something:
sizes come from the theme.
