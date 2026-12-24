# total-form on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The keyboard's own key says "next" and goes to the next field, and "done" in the last one, where it sends the form. In a browser build of the native form Enter does the same, where the web's Enter sends the form from any field.
- The key sends the form itself: the submit button's own `onClick` does not run, where a browser presses the button. With a submit button in the form and every one of them off, the key does nothing, as on the web.
- An iPhone's number pad has no such key, so a numeric field there is left with a tap.
- A refused submit focuses the first invalid field as the fields are drawn: row by row from the top, and from the left in a row. The web goes in the order of the document, so a form of two columns that is filled down each column differs.
- Only the fields of this entry are in that order. A control an app binds itself with `useFormContext` is neither focused by a refused submit nor reached by the "next" key.
- A read-only text field (`inputProps` with `readOnly: true` or `editable: false`) is drawn as a disabled one and takes no focus: a refused submit and the "next" key pass it by. On the web it keeps its look and takes the focus.
- The field is scrolled into view, clear of the keyboard, where the form stands in `Screen`, `AppFrame.Main`, a `Box` with `scroll`, a `ScrollArea` that is not sideways, `Panel`, a `SettingsLayout` with `fillHeight`, `SidebarContent`, `TableFilter`, `Dialog`, `AlertDialog`, `Modal`, `StackedModal`, `UsableModal`, `Popover` or `Drawer`, or in a piece built on one of them. In any other scroller, such as `InfiniteScroll`, `VirtualList`, `Timeline`, a table's own or a `ScrollView` of the app, the app does it. Where there is no room for the label, the control and the error together, it is the control that shows.
- `SubmitButton` is as wide as its label, at the left of the form, where the web's fills the form's width. In a row of buttons both are as wide as their label.
- `SubmitButton` wraps a label too long for its line, where the web's stays on one line.
- A device has no `aria-describedby`: a field's error is read as its accessibility hint. The ids an app gives (`describedBy` on `SubmitButton`, `aria-describedby` on a field) are read only when each is the `id` of a `FormMessage` in the form.
- `inputProps` of `TextField` takes the props of React Native's own text input. `onSubmitEditing` runs before the form's own and does not stop it; `enterKeyHint` or `returnKeyType` changes what the key says, not what it does; a `multiline` field keeps the key for a new line.
