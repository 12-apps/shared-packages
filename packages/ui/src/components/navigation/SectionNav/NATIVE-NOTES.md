# SectionNav on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `layout="bar"` only. `layout="rail"`, `back`, `heading`, the `more` slot and a `primary` that is a menu are left out of the native types, and `RaisedActionButton` is not exported.
- A slot acts through `onSelect` alone: `href` and `linkComponent` are accepted, so that one call serves both builds, and are not used. A slot with an `href` and no `onSelect` does nothing when pressed. Every slot is a button to a screen reader, never a link.
- `sectionNavBarInset` returns a number of design px, where the web returns a CSS `calc()` string, and ignores its theme. The safe area in it is the one at launch unless `bottomInset` says otherwise: a host whose device turns, or whose window splits, passes the live one.
- The raised icon never turns: only a menu has an open state.
- `trackingName` is written as `data-track` under react-native-web alone. A device has no attribute to write.
- A slot that `opens` something says whether that is open; a device has no word for what kind of thing it is, `dialog` or `menu`.
- `compact` takes effect at once, without the web's fold, and a slot has no tooltip.
- A slot's name is its label and then its counts ("Board, 3 pending, 12 queued"), where a browser reads the counts first. The badges carry no name of their own.
- The bar sizes and inks the house `Icon` only; any other icon is drawn as the caller made it.
- A long caption under the raised button ends in an ellipsis at two fifths of the bar, where the web lets it push the slots narrower.
- Labels grow with the reader's text size up to 1.3 times, since the bar's height is fixed; the quiet pill's number does not grow, and is in the slot's name.
- With a `primary`, the bar's box reaches up over the page by the height the button is raised, through a negative top margin, so that Android takes a touch on the whole button. A host that wraps the bar in a view of its own exactly as tall as the bar loses those touches there.
- The whole column of the raised button takes the press, caption included, where the web's target is the round button.
- A quiet pill at its cap (99+) has narrower sides than the web's, so that a wide platform font does not cover the badge beside it.
- The spinner of a `loading` control fills the icon's box (20 on iOS), so the label under it stays where it was; the web's is as small as its text.
- A pressed slot fades to 0.7 while the finger is down.
- Under react-native-web a `loading` or `dimmed` control is not marked `aria-disabled`, because its `Pressable` writes that from its own `disabled`; a device announces both as disabled.
