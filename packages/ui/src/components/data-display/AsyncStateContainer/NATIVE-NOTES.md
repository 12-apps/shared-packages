# AsyncStateContainer on React Native: known gaps

- `className` is web-only and absent from the native types; `style` and a `View`'s own props take its place.
- `data-state` reaches the DOM through react-native-web; a device has no data attributes and ignores it.
- Bare text in `children` or in any slot is drawn in the house `Text` (body), because React Native refuses text outside a `Text`; the web leaves it in the page's own type.
