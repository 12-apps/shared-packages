# CompactAlert

An [`Alert`](../Alert/Alert.md) for a tight place: a refusal over a sticky foot,
a warning in a narrow panel. It takes every prop `Alert` takes and draws the same
colours, icon and motion.

```tsx
import { CompactAlert } from '@12-apps/ui/data-display/CompactAlert';

<CompactAlert variant="danger" showIcon={false} closable closeLabel="Close" onClose={dismiss} description="No signal." />
```

| | `Alert` | `CompactAlert` |
|---|---|---|
| Padding | the comfortable room | 1 unit above and below, 1.5 at the sides |
| Close button's target | the size of its icon and its air | the theme's `fieldHeight`, both ways |

It is an entry of its own so that a page that shows only the `Alert` does not
ship it.
