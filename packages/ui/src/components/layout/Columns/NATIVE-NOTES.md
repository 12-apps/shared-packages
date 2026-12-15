# Columns on React Native — known gaps

- The first frame is one column: the box knows its width only after its first `onLayout`, so a box that is wide from the start draws stacked once and then moves to columns. The web's container query is right on the first paint.
- Each column is wrapped in a `View` of its own, so a child's `testID` is one level deeper than on the web, where the children are the grid's own items.
