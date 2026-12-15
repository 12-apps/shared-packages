# FactList

Label–value pairs, read-only: a device's state, model and last activity. Wide,
the labels are one column as wide as the widest of them and the values a
second, each pair centred on its row; below `stackBelow` px of the list's own
width, every value sits under its label.

```tsx
import { FactList } from '@12-apps/ui/data-display/FactList';

<FactList
  stackBelow={444}
  facts={[
    { key: 'state', label: 'State', value: <Chip label="Connected" /> },
    { key: 'model', label: 'Model', value: 'Epson TM-T20X', dataTestId: 'device-model' },
  ]}
/>
```

| prop | type | notes |
|---|---|---|
| `facts` | `{ key, label, value, dataTestId? }[]` | a string value is body text; any other node is drawn as it is |
| `stackBelow` | `number` | px of the list's own width below which the pairs stack; default 480 |
| `testID` / `dataTestId` | `string` | on the outer box |

Gaps: 16px between the columns, 10px between pairs, 2px between a label and
the value under it. The web is a `<dl>` in an `inline-size` container (named
per list), its grid switched by `@container`. Native: see
[NATIVE-NOTES.md](./NATIVE-NOTES.md).
