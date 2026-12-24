# total-form on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The keyboard's own key says "next" and goes to the next field, and "done" in the last one, where it sends the form. In a browser build of the native form Enter does the same, where the web's Enter sends the form from any field.
- The key sends the form itself: the submit button's own `onClick` does not run, where a browser presses the button. With a submit button in the form and every one of them off, the key does nothing, as on the web.
- An iPhone's number pad has no such key, so a numeric field there is left with a tap.
- A refused submit focuses the first invalid field as the fields are drawn: row by row from the top, and from the left in a row. The web goes in the order of the document, so a form of two columns that is filled down each column differs.
- Only the fields of this entry are in that order. A control an app binds itself with `useFormContext` is neither focused by a refused submit nor reached by the "next" key.
- The field is scrolled into view, clear of the keyboard, by the scrollers of this package around the form. In a scroller of the app's own, the app does it.
- `SubmitButton` wraps a label too long for its line, where the web's stays on one line.
- A device has no `aria-describedby`: a field's error is read as its accessibility hint. The ids an app gives (`describedBy` on `SubmitButton`, `aria-describedby` on a field) are read only when each is the `id` of a `FormMessage` in the form.
- `inputProps` of `TextField` takes the props of React Native's own text input. `onSubmitEditing` runs before the form's own and does not stop it; `enterKeyHint` or `returnKeyType` changes what the key says, not what it does; a `multiline` field keeps the key for a new line.
