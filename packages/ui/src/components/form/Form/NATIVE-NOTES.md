# Form on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `Form` is layout only. React Native has no form element, so there is no submit: `onSubmit` is left out of the native types, a `Button type="submit"` submits nothing and Enter does not either. The screen's own button calls the handler, and an `Input` that should submit takes it on `onSubmitEditing`.
- Pressing a `FormLabel` focuses the `Input` whose `id` equals its `htmlFor` (a `FormField` label's is the field's `name`), and gives that `Input` its accessible name when it has none of its own. They meet in `src/platform/field-focus.native.tsx`, provided by `FormField` and `FormControl`: a label outside both, or one that names no field, does nothing.
- Only `Input` registers, and with it `NumberField`, which draws one. `Select`, `InputOTP`, `Checkbox`, `Switch`, `RadioGroup` and `ToggleGroup` do not, so a label's press does not reach them; give them their own `label` or `aria-label`.
- React Native reads no `aria-describedby` on a device. A `FormMessage` that has an `id` is read as the `accessibilityHint` of an `Input` in the same `FormField` or `FormControl` whose `aria-describedby` names it. The error and helper text `FormField` draws itself has no `id`, as on the web: a caller wanting it read passes it to the field, as `accessibilityHint` on an `Input` and as `hint` on a `NumberField`.
- The children of an `inline` form are flex items that wrap, where the web lays them out as a block. A `Box` or a `Stack` takes a whole line, and so does a `FormField` that is the form's own child; a field deeper down is sized by the box that holds it. A share of the line (`flex`, `grow`, `basis`, or the same in `style`) is taken off the form's own children. A component that sets one inside itself, or that draws a row of fields, is not reached: put it in a `Box`.
- Fields side by side in a row shrink to fit it, but each starts from its content's width, and an empty `Input` has none on a device where a browser gives it its own. Put each `FormField` in a `Box flex={1}` for even fields.
- The keyboard is the screen's to avoid, not the form's: put the form in a `layout/Screen`, which avoids the keyboard and scrolls.
- The `sx` and DOM props of the web `<form>` are left out of the native types; `Form` takes a `View`'s own props and `style`.
