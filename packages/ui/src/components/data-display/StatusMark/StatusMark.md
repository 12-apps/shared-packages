# StatusMark

A round mark beside an item that says its state at a glance: done, missing,
optional. With a glyph it is a 22px circle in the tone's soft ground with the
glyph in the tone's ink; without one it is an 8px dot in the tone's ink.

```tsx
import { StatusMark } from '@12-apps/ui/data-display/StatusMark';

<StatusMark tone="success" glyph="✓" label="Done" />
<StatusMark tone="error" glyph="!" label="Missing" />
<StatusMark tone="neutral" glyph="–" label="Optional" />
<Chip icon={<StatusMark tone="inherit" />} label="Connected" variant="soft" color="success" />
```

| prop | type | notes |
|---|---|---|
| `tone` | `success` `warning` `error` `info` `neutral` `inherit` | a signal paints its soft ground (`softSignal`) and `main` ink; `neutral` the hover wash and secondary ink; `inherit` the ink it sits in (`currentColor`), for a dot in a chip |
| `glyph` | `string` | one character; none draws a dot |
| `label` | `string` | the accessible name (`role="img"`); none makes it decoration (`aria-hidden`) |
| `size` | `number` | diameter in design px; the glyph is 13/22 of it |
| `dataTestId` / `testID` | `string` | |

Never the only carrier of the state: say it in words beside the mark, or give it a `label`.
