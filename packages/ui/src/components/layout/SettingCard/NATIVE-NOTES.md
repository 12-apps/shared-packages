# SettingToggle and SettingGroup on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Only `SettingToggle` and `SettingGroup` are native, and neither has an entry yet: `SettingCard`, `SettingGrid` and the public exports come later.
- The summary is always shown whole. The web clamps it to two lines and opens the rest from an [i]; both are FUT-7846.
- The resting track is cut to 3:1 on `background.paper` and `background.default`. The web also cuts it on `uiSurfaces.page`, a token the native theme does not have: a host that paints its page in a third colour has to check the track on it.
- On a device the switch reads the title as its name, and a text summary with the save error as its hint, so neither text is a stop of its own. A summary that is a node stays readable by itself, and only the error goes in the hint. A user who turned hints off hears neither.
- `copy.saving` sits in a live region. Android announces it; iOS has no live region, so there the switch's busy state is what says it.
- Dragging over the row's words flips the switch, through react-native-web: the web tells a selection from a tap and native text is not selectable on a device either.
- `headingLevel` is accepted so a shared call site compiles, and has no effect: the title is the switch's name, not a heading.
- The spinner is `ActivityIndicator` at 16. iOS has two sizes only and draws its small one, 20.
- A group's rows dim and light with no transition.
- A group that is off disables its own rows. Another control inside it takes no touch and is hidden from a screen reader, but a browser's Tab still reaches it through react-native-web, which has no `inert`: pass that control `disabled` as well.
- A card is as tall as its content: there is no grid row to fill, so the web's `height: 100%` is not kept.
- Type is MUI's own (`subtitle1` at 16 over 28, `body2` at 14 over 20); a host that re-themes MUI's typography moves the web only.
- A group's title and switch take a touch across 40px of height (`hitSlop`), the touch floor, and are drawn at the web's 28 and 26; the web's take a click at the height they are drawn.
