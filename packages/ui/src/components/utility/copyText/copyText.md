# copyText

Puts a text on the clipboard, on both renderers, and answers whether it got
there. It draws nothing: the caller owns the button and what it says.

```tsx
import { copyText } from '@12-apps/ui/utility/copyText';

const onPress = async () => {
  if (await copyText(link)) setCopied(true);
  else selectTheField();
};
```

| what happened | answer |
|---|---|
| the text is on the clipboard | `true` |
| the browser refused (`NotAllowedError`, `SecurityError`) | `false` |
| the web page has no clipboard (its address is not secure) | `false` |
| anything else | the error is thrown |

- **Call it from a press.** A browser refuses a copy with no user gesture.
- **`false` is expected.** Leave the text where the reader can select it.
- **A thrown error is not.** Let it reach the host's error handler, or catch it.
- **Native**: the browser's clipboard under react-native-web, React Native's
  own `Clipboard` on a device.

`Code` and `CodeEditor` copy through it.
