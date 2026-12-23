# SequenceResolver on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The run closes with no exit to play: the native `Dialog` mounts and unmounts without a transition, so a `done: null` run that ends is gone at once, where the web keeps the last step on screen (inert) through its fade. Nothing on it can be pressed a second time either way.
- The see-all header puts the step label under the progress bar when the header itself is 300px wide or less, measured with `onLayout` after the first layout; the web asks a container query, so on native the first frame of a narrow header is drawn with the label in the row and moves under the bar one frame later.
- The phone sheet turns below 600px of `useWindowDimensions()` width, where the web reads the theme's `sm` media query; a host that re-themes MUI's `sm` moves the web only.
- `titleProps` carries `nativeID`, `id`, `role="heading"` and `tabIndex={-1}` for a react-native `Text`; the dialog is named by that `Text` in a browser (react-native-web), and on a device the title is announced as a heading when focus is sent to it.
- Keeping the keyboard in the dialog while a pressed button disables itself (`busy`) happens only in a browser (react-native-web), where it reads the document's active element; on a device a disabled button keeps the accessibility focus itself, so there is nothing to keep.
- Escape (react-native-web) and the device's Back close the resolver through the `Dialog`'s `onRequestBack` while the backdrop does nothing (`persistent`), as the web's Escape over its veil.
- react-native-web's `Modal` draws nothing under React `StrictMode` in jsdom, so the native tests drive the StrictMode close-once case only over an empty queue; the web's tests cover the answered last step under StrictMode.
