# BreakAfter

A text that may break after a mark: an id, a path, an operation name. In a
narrow column `webhook.charge.refunded` ends a line after a dot, not in the
middle of a word. Same props on the web and on React Native.

```tsx
import { BreakAfter } from '@12-apps/ui/typography/BreakAfter';
import { Text } from '@12-apps/ui/typography/Text';

<Text wrapAnywhere><BreakAfter text="webhook.charge.refunded" after="." /></Text>
```

| prop | type | notes |
|---|---|---|
| `text` | `string` | drawn whole, every character of it |
| `after` | `string` | the mark, one character or more; an empty one breaks nowhere |

- **It draws no element of its own.** The size, the colour and the test id are
  the `Text`'s round it. On native it must be inside a `Text`: React Native
  refuses words anywhere else.
- **Nothing is added to the text.** The web's break is a `<wbr>`, so what is
  copied, searched for or read out is the text itself.
- A part longer than the line is cut only where the `Text` allows it
  (`wrapAnywhere`).

Native: see [NATIVE-NOTES.md](./NATIVE-NOTES.md).
