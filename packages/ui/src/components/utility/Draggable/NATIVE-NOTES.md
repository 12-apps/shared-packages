# Draggable on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The box does not go through the native `Portal`: it is `position: absolute` in the view it is written in, so it holds the screen's edges only when it is written in the screen's root view, beside the `ScrollView`.
- The screen is counted inside the safe area: `spot` and the `left`, `top` and `screen` of a drop leave the insets out. With no `SafeAreaProvider` above it, the insets are 0.
- A `foot` that is a string is a CSS length, which a device cannot read: it counts as 0. A number has the bottom inset added to it.
- `pressThrough` lets a press through between the box's own children, not inside one of them: a child that is a plain view around a control still takes the press beside that control.
- A press is a drag after 4dp, not 6.
- iOS draws the `lifted` shadow with its own shadow, every other platform with a `drop-shadow` filter.
- A control inside cannot keep its presses from starting a drag, as stopping `pointerdown` does on the web.
- In a browser, through react-native-web, a mouse that leaves the box in one jump is not followed; a finger is.
- In a browser, through react-native-web, a finger's travel of less than about 15px is a tap: Chromium sends no `touchmove` before that. A device hears it from 4dp.
- With `onPress` the button is a `Pressable` inside the view that is dragged, where the web has one element: the ids, the `data-*` and the ref are the button's.
