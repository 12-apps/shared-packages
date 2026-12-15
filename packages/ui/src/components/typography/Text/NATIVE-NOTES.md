# Text on React Native — known gaps

- `align`'s `start` and `end` are React Native's `left` and `right`: its `textAlign` has no logical values. The web uses CSS's own `start` and `end`; the stories measure a left-to-right page only.
- `noWrap` is `numberOfLines={1}` with React Native's tail ellipsis: React Native has no `white-space`, so a line longer than its box is cut at the box with an ellipsis, where the web's `nowrap` lets it run past the box. Size the box for the text (an install code's digits), or let it wrap.
