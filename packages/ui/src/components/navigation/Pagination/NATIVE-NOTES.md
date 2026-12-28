# Pagination on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `className` is not in the native types: a native view has no class. Use `style`, which reaches the root.
- The props the web passes through to MUI are not in the native types: `renderItem`, `shape`, `classes`, `sx`, `defaultPage`, `componentName` and the HTML attributes. `aria-label` and `getItemAriaLabel` are, with MUI's own English words as their defaults.
- Hover has no touch equivalent: an item takes the web's hover wash while it is pressed, and the web's lift, growth and hover shadows are not drawn.
- `aria-current` marks the current page in a browser; a device has no such state, so a screen reader there says "selected".
- The page-size list is the native `Select`'s panel under the field, with that component's own gaps. Its value is set at 16px at every size, where the web draws 14, 16 and 18.
- A rounded item grows with a long page number, where the web's fixed circle lets the number spill over its edge.
- The numbers and the page info are set in MUI's own `body2` measures; a host that re-themes that variant moves the web only.
- In a row beside something else, a native view does not shrink as a web flex item does. The root is never wider than its parent; to share the row, pass `style={{ flexShrink: 1 }}`.
- Text given as `firstIcon`, `previousIcon`, `nextIcon` or `lastIcon` is set as the item's number is. An element given there keeps its own colour: it inherits none from the item, so give it one that suits the theme and the disabled state.
- Keyboard focus is not drawn as on the web, where MUI paints a `focusVisible` ground on the item: a browser draws its own outline here.
