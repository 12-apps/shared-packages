# Stepper on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The list is a `View` with `role="list"` and each step `role="listitem"`, not an `<ol>`. react-native-web announces it as a list, but there is no ordinal markup.
- A disabled step is `aria-disabled` on a pressable, not a `disabled` `<button>`. A step that is not clickable still announces itself as a button, and a press does nothing, as the web's `pointer-events: none` does.
- Hover has no touch equivalent: the circle's 1.05 scale and its darker hover fill are web-only. The colour change between states is drawn at once, with no 150ms transition.
- On a phone the web lets a horizontal step's column shrink to its longest word (`min-content`) and lets the connectors give up the rest. Native keeps the size stop's `minWidth` on every width, so a row of many steps can overflow a narrow screen. Pass `orientation="vertical"` there, or `dense`, which drops the floor on both renderers (a word wider than its column then breaks inside).
- The optional marker is a nested text run after the label, with no `<wbr>` break opportunity. A long label wraps by word, as React Native text does.
