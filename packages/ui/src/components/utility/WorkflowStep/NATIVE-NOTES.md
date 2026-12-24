# WorkflowStep on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- An interactive indicator drawn under 40px (`xs`, `sm`, `md`) answers a press 40px across through `hitSlop`, the phone's tap floor; the circle itself keeps the web's size.
- There is no hover state: the web's 1.1 scale and shadow on a hovered indicator have no pointer to follow on a phone.
- `animated` is accepted and draws nothing more: a step's colours change at once, with no transition.
- `className` is web-only, and `style` is a React Native view style for the bar, not a CSS style.
- A disabled indicator keeps the default cursor in a browser (the web shows `not-allowed`); on a device there is no cursor.
- The bar is a view with `role="progressbar"` and the web's `aria-value*` attributes, not a `div`; a device's reader announces it from the same values.
- A custom `icon`, `completedIcon` or `errorIcon` node is drawn as given: it takes no ink from the step (the web's MUI icons inherit the indicator's text colour), so a host passes an icon with its own colour.
- A disabled interactive indicator is a disabled `<button>` in a browser: it cannot be focused at all (the web's stays focusable with `tabIndex=-1`), and it takes no click or key.
- An interactive indicator is a `Pressable` with `role="button"`; react-native-web draws it as a `<button type="button">`, which the browser itself presses on Enter and Space.
