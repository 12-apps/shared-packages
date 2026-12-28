# Separator on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `variant="gradient"` and `className` are the web's: React Native core paints no gradient and has no classes.
- Dashed and dotted rules are an SVG stroke (`react-native-svg`, which this component needs), not a border: dash and gap are three thicknesses, dot and gap one, so they are not the browser's exact pattern.
- A `margin` or `length` string is read as px, rem, em or a percentage; `calc()` and viewport units fall back to the size's margin and the full run.
- A device screen reader has no separator role: it passes over the line and reads a label as text. `role` and `aria-orientation` reach the DOM under react-native-web.
- A vertical rule belongs in a row or a sized column: in a column with no height, one with no `length` or a relative one grows to a share of the window, where the web draws nothing.
- A labelled separator never shrinks, so a column keeps its label whole. Across a row a long label, or any `length`, takes its own width and pushes what follows out, where the web gives way.
