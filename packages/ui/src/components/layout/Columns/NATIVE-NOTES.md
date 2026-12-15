# Columns on React Native — known gaps

- The first frame is one column: the box knows its width only after its first `onLayout`, so a box that is wide from the start draws stacked once and then moves to columns; a live resize across `from` draws one frame of the old layout. The web measures in a layout effect, before its first paint.
- Each child sits in a cell `View` of its own, so a child's `testID` is one level below the box, where the web's children are the grid's own items.
