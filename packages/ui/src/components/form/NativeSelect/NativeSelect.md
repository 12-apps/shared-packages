# NativeSelect

The browser's own select: a real `<select>`, so a phone opens the picker of its
system. Same props on the web and on React Native, where it is the library's
native `Select`.

```tsx
import { NativeSelect } from '@12-apps/ui/form/NativeSelect';

<NativeSelect
  aria-label="Store"
  size="sm"
  value={store ?? ''}
  options={[{ value: '', label: 'All stores' }, ...stores]}
  onChange={(value) => setStore(value || undefined)}
/>
```

| prop | type | notes |
|---|---|---|
| `aria-label` | `string` | required: the field draws no label of its own |
| `options` | `{ value, label, disabled? }[]` | values are strings, one each |
| `value` | `string` | the chosen option's value |
| `onChange` | `(value: string) => void` | the value, not the event |
| `size` | `'sm'` `'md'` | default `'md'`; `'sm'` is still 40px high, a finger's target |
| `fullWidth` | `boolean` | default true. False is as wide as the longest option, never wider than the parent |
| `disabled` | `boolean` | |
| `testID` / `dataTestId` / `data-testid` | `string` | default `native-select`; on the web it is on the `<select>` itself |

A value too long for the field ends in an ellipsis.

## Which select

- A filter or a short choice where the phone's own picker is the better list:
  this one.
- A field of a form, with a label, helper text, an error or a search box:
  `form/Select`.

Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).
