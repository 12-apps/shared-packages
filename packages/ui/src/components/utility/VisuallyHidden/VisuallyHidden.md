# VisuallyHidden

Text a screen reader hears and the screen does not draw: the unit of a bare
number ("3" on screen, "3 devices" read), the name of an icon-only state.

```tsx
import { VisuallyHidden } from '@12-apps/ui/utility/VisuallyHidden';

<Box direction="row" gap={1} align="center">
  <Chip label="3" aria-hidden />
  <VisuallyHidden>3 devices</VisuallyHidden>
</Box>
```

| prop | type | notes |
|---|---|---|
| `children` | `ReactNode` | plain text |
| `id` (web) / `nativeID` (native) | `string` | for `aria-describedby` on the web |
| `dataTestId` / `testID` | `string` | |

The web draws the clip pattern (one pixel, clipped, out of the flow), never
`display: none` or `visibility: hidden`, which hide it from assistive
technology too. Native draws a one-point `Text` out of the flow with
transparent ink: place it in a `Box`, not inside a `Text`.
