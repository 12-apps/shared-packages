# CepField on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The field stays editable while the CEP is looked up, so the keyboard and the caret stay: the web turns its input off and fades it until the answer. A CEP typed over an open lookup drops the older answer, as it does on the web.
- An answer that comes after the field is gone is dropped: `onResolved` and `onNotFound` are not called, where the web still calls them.
- `passwordManagers` is not in the native types: it writes `data-*` attributes on an `<input>`, and there is none here. `autoComplete="off"` is what tells the system not to offer a fill.
- `autoComplete` takes React Native's own values, not any string.
- A device has no `aria-describedby`: the error, or the status line, is read as the field's accessibility hint, before the hint a `Tooltip` around the field hands it.
- `labelPlacement="inside"` puts the label above the box, as the native `Input` does with its `label`: there is no floating label.
