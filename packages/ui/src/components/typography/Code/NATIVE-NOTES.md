# Code on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The copy button and the language badge have no backdrop blur: React Native has no `backdrop-filter`, so they sit on their translucent paper ground with nothing blurred behind it.
- The copy button's hover scale has no touch equivalent; its pressed state takes the web's hover ground instead.
- The web's "Copy code" tooltip is the button's accessible name (`aria-label`) instead: a phone has no hover to show a tooltip on.
- A long line scrolls inside a horizontal `ScrollView`; the language badge and the copy button stay pinned to the frame, as on the web, where they are positioned outside the scrolled `<pre>`.
- `size="xl"` has no step on either renderer: the web falls back to MUI's defaults and native draws no padding and the inherited text size.
- An inline `Code` nested in a parent `Text` loses its padding and border on iOS, where a nested `Text` is a run and takes no box of its own.
- On a device the copy uses React Native's `Clipboard` (deprecated, but the only one this package may depend on); under react-native-web it uses the browser's `navigator.clipboard`.
- An inline `Code` at the top level renders a `<div>` under react-native-web (a top-level `Text`), not the web's `<span>`; nested in a `Text` it renders a `<span>`. The stories that assert the tag name are skipped on native for that reason.
- A block never wraps: `style={{ whiteSpace: 'pre-wrap' }}`, which wraps a web block by overriding its `white-space: pre`, has no React Native equivalent, so the native block always scrolls its long lines (the `LongCodeWithWrap` story's second block).
