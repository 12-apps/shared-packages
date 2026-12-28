# ScrollArea on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The system draws the scrollbar, so `scrollbarSize`, `scrollbarColor`, `scrollbarTrackColor`, `autoHide` and `autoHideDelay` are web-only, and the `overlay` variant looks like `default`. `alwaysShowScrollbar` works on Android only; iOS has no such setting.
- `className` and `sx` are web-only, because a device has no CSS; `style` places the area.
- `width`, `height`, `maxWidth` and `maxHeight` take dp, `'auto'` or a percentage. CSS lengths such as `50vh` or `clamp()` are web-only. Lengths do not follow the device's text size; the web scales them with the theme's type scale.
- `contentPadding` is a number of spacing steps; the web also takes a CSS string.
- `variant="glass"` tints the scroll-to-top button without the web's backdrop blur, because React Native has no backdrop filter.
- The content dims at once while it loads, to 0.9, so the area's own text keeps 4.5:1 with the package's theme; the web fades it over 300ms, to 0.5.
- A press on the scroll-to-top button shows the colour the web shows under the mouse, because a device has no hover; there is no ripple.
- The scroll-to-top arrow takes the ink that reads on its background; the web draws it in MUI's default button ink.
- `smoothScroll` drives the scroll-to-top button only; a host that scrolls through `scrollRef` says `animated` itself. In a browser, a `scrollTo` with no `x` also takes a `both` area back to its left edge, which is react-native-web's default: such a host passes the `x` to keep. The button keeps the sideways place. A person who asked for less motion goes back at once.
- `onScroll` gives React Native's event (`nativeEvent.contentOffset`), and `scrollRef` a `ScrollView`: on a device, the vertical one when `orientation` is `both`.
- A `VirtualList` or `VirtualGrid` inside is not handed the area's scroller, as the web does; neither has a native build yet (FUT-7815).
- On Android an area with a height of its own ends where the soft keyboard starts, so `onResize` reports the smaller size; one as tall as its content leaves the keyboard to the scroller around it. A sideways area does nothing about the keyboard.
- On iOS, a change between `vertical` and `horizontal` while the keyboard is open keeps the bottom room it had, or makes none, until the keyboard next moves.
- VoiceOver reads the content and not `regionLabel`, because it does not announce a container that is not itself an element; TalkBack and a browser read the name.
- Bare strings are set in MUI's default `body1` numbers; a host that re-themes MUI's typography moves the web only.
- With `orientation="both"` a device gets two scrollers, one inside the other, because React Native's Android scroll views (`ReactScrollView`, `ReactHorizontalScrollView`) each scroll one way: there a diagonal swipe moves one axis. iOS gets the same two; whether one would do there has not been tried on a device. The sideways bar sits at the end of the content, not at the bottom edge of the area. In react-native-web the area is one scroller, like the web's: a diagonal swipe or wheel moves both axes, at 390 and 1280 px wide.
- Another `orientation`, or content that comes or goes, starts the area at the top; the web keeps the place. On a device a change to or from `both` also starts the content over, as does one between vertical and horizontal on Android, where React Native uses another native view for each: text typed in an uncontrolled field and its focus are lost, so a host that changes `orientation` keeps such text in its own state.
- Inside `PullRefresh` it hands its scroller the platform's refresh control; the web's pull is on the page, not on the scroller. A horizontal area has none.
