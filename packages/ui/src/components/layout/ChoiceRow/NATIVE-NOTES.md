# ChoiceRow on React Native — known gaps

- A row of two is transparent for its first frames: the row's width comes with its first `onLayout`, each option's one-line width with its copy's. The options are laid out side by side meanwhile, in the tree. The web decides before its first paint.
- jsdom and any test renderer send no layout event, so there a row of two stays side by side and at opacity 0. Find an option by its test id or text; do not assert that it is visible, or supply the layout as `ChoiceRow.native.test.tsx` does.
- Only `Button` and `RowButton` report their one-line width. Two options of any other kind sit side by side whatever they hold. A component of your own that renders one `Button` is measured through it.
- An option is drawn twice for the measure, the second time clipped to nothing. Test ids, ids, refs and handlers are taken off the elements it is given; an id written inside a component of your own (an icon that names itself) cannot be, and is found twice.
- A `Button` label takes a second line only as a stacked option. Outside a `ChoiceRow` it is one line, as before.
- Each option sits in a `View` of its own, so its `testID` is one level below the group; on the web the options are the group's own children.
- Under react-native-web a layout event carries whole px, so the measure can be up to half a px off per option. A device reports fractions.
