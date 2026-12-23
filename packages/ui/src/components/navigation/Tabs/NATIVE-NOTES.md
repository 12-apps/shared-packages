# Tabs on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Hover has no touch equivalent, so a press stands in for it: the default tab's wash, the pill's `alpha(primary, 0.08)` (`primary.dark` when selected), the underline tab's primary ink and the enclosed tab's `action.selected` ground.
- The selected tab's bar is drawn on the tab itself: it does not slide from one tab to the next, and the default variant's bar is flat `primary.main`, not the web's gradient from `primary.main` to `primary.dark`.
- Colours the web draws under 4.5:1 are held at it here (3:1 for the close glyph). An idle enclosed tab sits on `action.hover` as the token is, where the web resets its alpha to a half and gets a mid grey. The warning count's ink is `warning.dark`, stepped darker in light mode. The danger count and the badge take the ink a solid `Button` takes on `danger`, which is dark in dark mode. A pressed selected pill is stepped until its label reads, and the close glyph on a selected pill is in the pill's own ink.
- A neutral or warning count is opaque, its wash laid on the paper; the web's is translucent, and on a selected pill the brand colour shows through it.
- An empty `items` draws no strip at all; the web keeps the height of one tab, so there the content below does not move when the tabs arrive.
- Labels keep the case they are written in. MUI's `button` type uppercases the default, pills and enclosed tabs on the web, unless the host's theme turns that off.
- A vertical strip's bar sits on the right edge of each selected tab, not on the edge of the strip.
- `indicatorColor` also paints the default variant's bar, and `size` also sizes pills, underline and enclosed tabs; the web's variant styles hide both there.
- A strip that is not `scrollable` shrinks its tabs and wraps their labels when they do not fit; the web keeps each tab at its own width and clips the row. A single word wider than its tab's share cannot wrap: it breaks on a device and runs over the tab's edge under react-native-web, so a strip that may not fit should be `scrollable`. At 320dp two tabs leave about 112dp of text each: "Histórico de pagamentos recebidos" takes three lines there.
- `scrollButtons` and `allowScrollButtonsMobile` draw nothing: a `scrollable` strip is swiped.
- A `scrollable` strip scrolls to the selected tab when it is first laid out, when its `orientation` changes (at once, from the start), when the selection moves, and when that tab reports a new place or size or the strip a new size. A device reports a tab that only moved, because the tabs were reordered or an earlier one changed width, so the strip follows it; react-native-web reports nothing for it, so there the strip stays where it is.
- `sticky` and `stickyOffset` do nothing: React Native has no sticky position, so the host places the strip above what scrolls.
- `className` (the strip's, a tab's and `tabPanelProps`') has no native twin; `style` and `tabPanelProps.style` take its place.
- An `icon` node keeps the size and colour it was given: a native renderer cannot recolour an arbitrary node as the web's `currentColor` does. A text or emoji icon takes the tab's ink.
- The keyboard contract (arrows, Home, End, Space, one tab stop) is answered under react-native-web only; React Native delivers no key events to a `View`.
- A `closable` tab's button cannot be reached by a device's screen reader, which stops at the tab, so there the tab also offers "close" as an accessibility action, named by `closeTabLabel`.
- Pressing the tab already selected reports nothing, as `onChange` does on the web, but there is no bubbled click for a host to listen to on a wrapper.
- `density="compact"` draws, and so presses, a 30dp tall tab: under the 44dp a touch target should have. The host decides where that is acceptable.
