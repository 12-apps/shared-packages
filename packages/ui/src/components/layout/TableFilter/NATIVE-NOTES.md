# TableFilter on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `Layout` and `Main` take `style` in the place of the web's `className`. Every other prop has the web's name and type.
- In a window narrower than the theme's `sm` (600) the open panel covers the whole `Layout`, where the web keeps 280px beside the list. It fades in, the list under it leaves the accessibility tree, and Android's Back closes it through `onOpenChange(false)`. The filter trigger stays outside `Layout`, so it still closes the panel.
- `Layout` fills its parent (`flex: 1`), so the parent needs a height: inside a page's own `ScrollView` a covering panel is only as tall as the list under it.
- `Main` is a `ScrollView`, so a `FlatList` in it is not virtualized.
- In the covering panel an option's row is 44 tall, not 24, to be a finger's target.
- `RangeField` accepts `step` and does nothing with it: a native field has no stepper. It takes a decimal comma as well as a point.
- The panel's room above the soft keyboard is measured from `Keyboard` events on Android and left to the scroller's own inset on iOS. The tests drive the events; a real keyboard needs a device.
- Inside a React Native `Modal`, Android's Back goes to the `Modal`'s `onRequestClose` and never reaches the panel: a host that puts the filter there closes the open panel from that handler.
