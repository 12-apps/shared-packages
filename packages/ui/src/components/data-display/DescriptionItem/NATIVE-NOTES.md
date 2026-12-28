# DescriptionItem on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- There is no `className`: a class means nothing on a device. The root takes a `style` instead.
- `align` reaches the label and the value's own text. An element given as `value` is placed on that edge as a box, but text inside it keeps its own alignment: React Native text inherits none from the view around it.
- Text in a fragment or an array given as `value` is set as a plain value is, semibold at 14px. The web leaves it in the type of the page around it.
- The label is drawn at full strength, 5.74:1 on white. The web keeps the caption's 0.8 fade, which leaves its label at 3.71:1.
- In a horizontal pair a label longer than 60% of the row wraps. On the web the label never shrinks, and a long one pushes its value out of a narrow screen.
- In a row beside something else, a native view does not shrink as a web flex item does. The root is never wider than its parent; to share the row, pass `style={{ flexShrink: 1 }}`.
