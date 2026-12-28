# CepField on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- While the CEP is looked up the text keeps its full ink, where the web fades it until the answer. Both stay editable, with the keyboard and the caret, and on both a CEP typed over an open lookup drops the older answer.
- A CEP left for another one and typed back inside the wait is asked for again. The web does not ask again, and its status stays on loading.
- An answer that comes after the field is gone is dropped: `onResolved` and `onNotFound` are not called, where the web still calls them. An answer in the first moment after the unmount, about 2 ms, still calls them. A field that a Suspense boundary only hides is still there, and its answer is reported.
- `passwordManagers` is not in the native types: it writes `data-*` attributes on an `<input>`, and there is none here. `autoComplete="off"` is what tells the system not to offer a fill.
- `autoComplete` takes React Native's own values, not any string.
- A device has no `aria-describedby`: the error, or the status line, is read as the field's accessibility hint, before the hint a `Tooltip` around the field hands it.
- `labelPlacement="inside"` puts the label above the box, as the native `Input` does with its `label`: there is no floating label.
- `inputRef`, `enterKeyHint` and `onSubmitEditing` are native only, handed to the `Input`: a form moves the focus and answers the keyboard's own key through them. A device's number pad may draw no such key.
