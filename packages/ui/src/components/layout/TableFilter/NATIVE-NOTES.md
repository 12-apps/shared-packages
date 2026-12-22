# TableFilter on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `Layout` and `Main` take `style` in the place of the web's `className`. `RangeField` has no `step`. Every other prop has the web's name and type.
- In a window narrower than the theme's `sm` (600) the open panel covers the whole `Layout`, where the web keeps 280px beside the list. It fades in, the list under it leaves the accessibility tree, and Android's Back closes it through `onOpenChange(false)`. The filter trigger stays outside `Layout`, so it still closes the panel.
- As on the web, the filters leave at the first frame of a close and only the panel's empty frame moves. Below `sm` that frame is a sheet that fades out over the list, and a tap on it already reaches the list.
- While the panel covers the list, a hardware keyboard's Tab still reaches the list under it: React Native has no prop that takes a whole subtree out of keyboard focus.
- One animation drives the panel, so its content fades in on the slide's curve, later than the web's own 200 ms fade. Under reduced motion it opens with no fade, where the web keeps the fade.
- `Layout` fills its parent (`flex: 1`), so the parent needs a height: inside a page's own `ScrollView` a covering panel is only as tall as the list under it.
- `Main` is a `ScrollView`, so a `FlatList` in it is not virtualized.
- In the covering panel an option's row is 44 tall, not 24, to be a finger's target.
- `RangeField` leaves out the web's `step`, because a native field has no stepper: a caller that shares its props between both builds passes `step` on the web only. The field takes a decimal comma as well as a point.
- A finger on a button does not blur a text field, as a browser's press does. The panel's own "clear all" empties what was typed and not committed; a host's clear button outside the panel does not, unless the value it clears was already set.
- When the host does not clear its values on "clear all", native goes back to the host's value, for a bound and for a keyword still being typed under a finger, where the web keeps the text.
- The panel's room above the soft keyboard is measured from `Keyboard` events on Android and left to the scroller's own inset on iOS. The tests drive the events; a real keyboard needs a device.
- Inside a React Native `Modal`, Android's Back goes to the `Modal`'s `onRequestClose` and never reaches the panel: a host that puts the filter there closes the open panel from that handler.
