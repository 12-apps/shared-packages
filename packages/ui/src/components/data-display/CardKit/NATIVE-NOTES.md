# CardKit on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The shared error is a `FixedLayer` at the bottom edge holding the same danger `Alert`, where the web draws an MUI `Snackbar`. It closes by its own button or after `autoHideMs`, and every failure restarts the wait, the same words twice included. `FixedLayer` sits at the bottom of the view it is written in, so `CardActionsProvider` belongs at the screen's root, outside its `ScrollView`: inside one, the alert is drawn at the bottom of the scrolled content, off the screen.
- `BodyHeading` and an empty `TagList` read the web's `text.disabled`, which has no `Text` role: native draws them in the secondary ink (the heading as an `overline`, the empty sentence as a faded `caption`).
- `DetailColumns` measures its own width (a `Box` `container`) and folds to one column under 900 dp, the web's `md`; on the first frame, before the width is measured, it draws two columns.
- The kebab, `rowActionsToMenuItems` and both confirm hooks behave as on the web: `CardKebab` is `navigation/DropdownMenu`'s native one, and the hooks share their state with the web (`use-remove-confirm.core.ts`, `use-row-confirm.core.ts`) and draw the native `ConfirmActionDialog`.
