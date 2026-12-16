# Text on React Native — known gaps

- `align`'s `start` and `end` are React Native's `left` and `right`: its `textAlign` has no logical values. The web uses CSS's own `start` and `end`; the stories measure a left-to-right page only.
- `noWrap` is `numberOfLines={1}` with React Native's tail ellipsis: React Native has no `white-space`, so a line longer than its box is cut at the box with an ellipsis, where the web's `nowrap` lets it run past the box. Size the box for the text (an install code's digits), or let it wrap.
- A px `size` and `lineHeight` are drawn as dp, the line height multiplied out against the size (React Native's `lineHeight` is absolute), so a host that scales its root font size moves the web's rem and not native's dp, as for the scale's own steps.
- `truncate` is `numberOfLines={1}` with `ellipsizeMode="tail"`: the same line cut at the box with an ellipsis; the web also needs the box to shrink (`minWidth={0}` on a flex child), native cuts at whatever width the text is given.
- `lines={n}` is `numberOfLines={n}` with `ellipsizeMode="tail"`: the platform ends the last line with an ellipsis where the web's line clamp does; react-native-web draws it as the same `-webkit-line-clamp`.
- `ink="inverse"` draws `background.paper` and `ink="inverseDefault"` `background.default` on both renderers. It is named on the `Text` rather than read from the box it sits in: neither renderer hands a `Box`'s ground down to its text, so an `onTint` that guessed the ground would change every tinted text drawn today. Pair it with `Box bg="inverse"`.
