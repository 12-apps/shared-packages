# DescriptionItem on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- There is no `className`: a class means nothing on a device. The root takes a `style` instead.
- `align` reaches the label and a plain text or number value. A node given as `value` is placed on that edge as a box, but text inside it keeps its own alignment: React Native text inherits none from the view around it.
- In a horizontal pair a label longer than 60% of the row wraps. On the web the label never shrinks, and a long one pushes its value out of a narrow screen.
