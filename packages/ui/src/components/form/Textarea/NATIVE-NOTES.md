# Textarea on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `rich` (a DOM editor) and `resizable` (a corner to drag) have no native build: the native `variant` is `default` or `autosize`, and `richEditorCopy` is absent.
- `icon`, `iconPosition`, `glass`, `glassLabel`, `glow` and `gradient` are absent from the native types.
- MUI's and the DOM's props (`sx`, `className`, `style`, `name`, `rows`, `cols`, `onKeyDown`) are absent too. The list is closed, unlike `form/Input`'s: `numberOfLines`, `scrollEnabled` or `allowFontScaling` would break the count of lines the height is made of.
- The box is as tall as its own text because a device lays a multiline `TextInput` out at it, between a floor of `minRows` and, in `autosize`, a cap of `maxRows`; no height is set from a measurement. react-native-web does not do this, so there the box carries the CSS `field-sizing: content`: the native Storybook proves the floor, the cap and the paint, never the device's own growing and shrinking. A browser without `field-sizing` keeps the floor and scrolls.
- Also unproven by react-native-web: `scrollEnabled` (off until the box meets its cap, so an iOS text does not jump before it grows), Android's top alignment and font padding, and rows at a larger system font.
- One row is the line height of the size (14, 16, 19, 21, 23) times the reader's font scale. The web names no line height and takes the font's own, so a host font with taller lines makes the web box taller. Android 14 scales large text less than small, so at the largest settings a box may open a few points taller than its rows.
- Unproven: on Android, a disabled or read-only box at its cap may not scroll, so its text past the cap could not be read. React Native turns `editable={false}` into a disabled Android view, and no device was tried.
- In a browser, `field-sizing: content` also takes the box's width from its text when the parent shrinks to fit its content; in a full-width layout the width is right. No device has the style.
- A disabled box greys its border and its text, as every native field does; the web's looks the same as an enabled one.
- A long label wraps onto a second line.
- The error reaches a screen reader through the helper text, or through a `FormMessage` that `aria-describedby` names, which is read as the box's hint inside a `FormField` or a `FormControl`. React Native has no `aria-invalid`, `aria-required` or `aria-describedby` of its own; only react-native-web forwards them.
- The focus ring is a `boxShadow`, which needs React Native's New Architecture; without it the 2px border alone marks the focus.
- Text is set in MUI's own numbers (`body1`, `caption`); a host that re-themes MUI's typography variants moves the web only.
