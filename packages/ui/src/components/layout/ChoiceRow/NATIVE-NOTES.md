# ChoiceRow on React Native — known gaps

- A row of two is transparent for its first frames: the row's width comes with its first `onLayout`, each option's one-line width with its copy's. The options are laid out side by side meanwhile, in the tree. The web decides before its first paint.
- jsdom and any test renderer send no layout event, so there a row of two stays side by side and at opacity 0. Find an option by its test id or text; do not assert that it is visible, or supply the layout as `ChoiceRow.native.test.tsx` does.
- Only `Button` and `RowButton` report their one-line width. Two options of any other kind sit side by side whatever they hold. A component of your own that renders one `Button` is measured through it.
- An option is drawn twice for the measure, the second time clipped to nothing. Test ids, ids, refs and handlers are taken off the elements it is given; an id written inside a component of your own (an icon that names itself) cannot be, and is found twice.
- A `Button` label takes a second line only as a stacked option. Outside a `ChoiceRow` it is one line, as before.
- Each option sits in a `View` of its own, so its `testID` is one level below the group; on the web the options are the group's own children.
- A layout event's width can be off by up to half a px: react-native-web reports whole px, for the row and for each option's copy; a device reports the fractions it drew. Two columns are drawn only when they fit with all three off the wrong way, 1.5px in all, so a label is never cut. In exchange a pair that fits with less than 3px to spare (1.5px where the reports are exact) may stack, where the web, which reads exact widths, keeps two columns.
- The row does not give way to a sibling: in a `Box` or `Stack` laid out as a row it takes that whole row and pushes the others past its end, where the web's shrinks. Put it in a `<Box flex={1}>` there. A `fullWidth` `Button` beside it, or beside that `Box`, keeps its label's width.
