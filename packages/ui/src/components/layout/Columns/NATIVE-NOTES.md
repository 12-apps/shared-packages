# Columns on React Native — known gaps

- The first frame is one column: the box knows its width only after its first `onLayout`, so a box that is wide from the start draws stacked once and then moves to columns. The web's container query is right on the first paint.
- Each child sits in a cell `View` inside a row `View`, in both layouts, so a child's `testID` is two levels below the box, where the web's children are the grid's own items.
